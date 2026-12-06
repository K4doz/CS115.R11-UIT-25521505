import {
  spectralCluster,
  kMeansPlusPlus,
  adjustedRandIndex,
} from './math.js';
import {
  generatePreset,
  appendCustomPoints,
} from './datasets.js';
import {
  HUD_SCALE_DEFAULT,
  HUD_SCALE_STEP,
  clampHudScale,
  resolveViewportProfile,
} from './viewport.js';
import { createParticleRenderer } from './particles.js';
import { I18N } from './i18n.js';

const MAX_POINTS = 320;
const SCALE_STORAGE_KEY = 'cs115_spectral_hud_scale';

function loadSavedScale() {
  try {
    const raw = window.localStorage.getItem(SCALE_STORAGE_KEY);
    return raw ? clampHudScale(Number(raw)) : HUD_SCALE_DEFAULT;
  } catch {
    return HUD_SCALE_DEFAULT;
  }
}

function persistScale(scale) {
  try {
    window.localStorage.setItem(SCALE_STORAGE_KEY, String(scale));
  } catch {
    // Ignore storage quota or sandboxed iframe errors
  }
}

const initialDataset = generatePreset('moons', 180, 0.06, 42);
const initialScale = loadSavedScale();
const initialProfile = resolveViewportProfile(window.innerWidth, window.innerHeight, {
  hudScale: initialScale,
});

let state = Object.freeze({
  lang: 'vi',
  stage: 0,
  preset: 'moons',
  noise: 0.06,
  nSamples: 180,
  seed: 42,
  tool: 'observe',
  variant: 'njw',
  affinity: 'rbf',
  sigma: initialDataset.suggestedSigma,
  nNeighbors: initialDataset.suggestedKnn,
  k: initialDataset.defaultK,
  colorMode: 'spectral',
  hudHidden: false,
  hudScale: initialScale,
  deviceMode: 'auto',
  ratioMode: 'auto',
  orientationMode: 'auto',
  displayOpen: false,
  profile: initialProfile,
  dataset: initialDataset,
  result: null,
  kmLabels: null,
  ariSpectral: null,
  ariKmeans: null,
  solveMs: 0,
  errorKey: null,
});

function updateState(patch) {
  state = Object.freeze({ ...state, ...patch });
  return state;
}

// DOM references
const appEl = document.getElementById('app');
const fieldCanvas = document.getElementById('stageCanvas');
const overlayCanvas = document.getElementById('overlayCanvas');
const brandTextEl = document.getElementById('brandText');
const stageKickerEl = document.getElementById('stageKicker');
const headPrefixEl = document.getElementById('headPrefix');
const headEmEl = document.getElementById('headEm');
const stageFormulaEl = document.getElementById('stageFormula');
const stageDescEl = document.getElementById('stageDesc');
const statusBannerEl = document.getElementById('statusBanner');
const stepperEl = document.getElementById('stepper');
const timelineProgressEl = document.getElementById('timelineProgress');
const langToggleEl = document.getElementById('langToggle');
const hudToggleEl = document.getElementById('hudToggle');
const hudRestoreEl = document.getElementById('hudRestore');
const controlsBlockEl = document.getElementById('controlsBlock');
const railCollapseEl = document.getElementById('railCollapse');
const collapseGlyphEl = document.getElementById('collapseGlyph');
const canvasHintEl = document.getElementById('canvasHint');
const footerLeftEl = document.getElementById('footerLeft');

const scaleDownBtn = document.getElementById('scaleDownBtn');
const scaleResetBtn = document.getElementById('scaleResetBtn');
const scaleUpBtn = document.getElementById('scaleUpBtn');
const displayBtn = document.getElementById('displayBtn');
const displayPopover = document.getElementById('displayPopover');
const displayCloseBtn = document.getElementById('displayCloseBtn');
const hudScaleSlider = document.getElementById('hudScaleSlider');
const hudScaleVal = document.getElementById('hudScaleVal');
const popScaleReset = document.getElementById('popScaleReset');
const displayMetaEl = document.getElementById('displayMeta');

const noiseSlider = document.getElementById('noiseSlider');
const noiseVal = document.getElementById('noiseVal');
const samplesSlider = document.getElementById('samplesSlider');
const samplesVal = document.getElementById('samplesVal');
const sigmaRow = document.getElementById('sigmaRow');
const sigmaSlider = document.getElementById('sigmaSlider');
const sigmaVal = document.getElementById('sigmaVal');
const knnRow = document.getElementById('knnRow');
const knnSlider = document.getElementById('knnSlider');
const knnVal = document.getElementById('knnVal');
const kSlider = document.getElementById('kSlider');
const kVal = document.getElementById('kVal');
const autoKBtn = document.getElementById('autoKBtn');
const resetBtn = document.getElementById('resetBtn');

const ariPrimaryEl = document.getElementById('ariPrimary');
const lblAriMainEl = document.getElementById('lblAriMain');
const ariSecondaryLineEl = document.getElementById('ariSecondaryLine');
const spectrumBarsEl = document.getElementById('spectrumBars');
const eigengapBadgeEl = document.getElementById('eigengapBadge');

const renderer = createParticleRenderer(fieldCanvas, overlayCanvas);

window.__SPECTRAL_DEMO__ = {
  isWebGL: () => renderer.isWebGL(),
  getProfile: () => state.profile,
};

function applyViewportProfile() {
  const profile = resolveViewportProfile(window.innerWidth, window.innerHeight, {
    deviceMode: state.deviceMode,
    ratioMode: state.ratioMode,
    orientationMode: state.orientationMode,
    hudScale: state.hudScale,
  });
  updateState({ profile });

  appEl.dataset.layout = profile.layoutMode;
  appEl.dataset.ratio = profile.ratioKey;
  appEl.dataset.device = profile.device;
  appEl.dataset.orientation = profile.orientation;
  appEl.classList.toggle('is-framed', profile.isFramed);
  appEl.style.setProperty('--eff-scale', profile.effectiveScale.toFixed(3));

  if (profile.isFramed) {
    appEl.style.width = `${profile.frameW}px`;
    appEl.style.height = `${profile.frameH}px`;
  } else {
    appEl.style.width = '100%';
    appEl.style.height = '100%';
  }

  renderer.resize();
}

function setHudScale(nextScale) {
  const clamped = clampHudScale(nextScale);
  persistScale(clamped);
  updateState({ hudScale: clamped });
  applyViewportProfile();
  syncUI();
  pushSceneToRenderer();
}

function computeModel() {
  const { dataset, k, variant, affinity, sigma, nNeighbors, seed } = state;
  const n = dataset.points.length;

  if (n < k + 2) {
    updateState({
      result: null,
      kmLabels: null,
      ariSpectral: null,
      ariKmeans: null,
      solveMs: 0,
      errorKey: 'errNeedPoints',
    });
    return;
  }

  const t0 = performance.now();
  try {
    const res = spectralCluster(dataset.points, {
      nClusters: k,
      variant,
      affinity,
      sigma,
      nNeighbors,
      seed,
    });
    const km = kMeansPlusPlus(dataset.points, k, 10, seed);
    const solveMs = Math.max(1, Math.round(performance.now() - t0));
    const ariSpectral = adjustedRandIndex(dataset.labels, res.labels);
    const ariKmeans = adjustedRandIndex(dataset.labels, km.labels);

    updateState({
      result: res,
      kmLabels: km.labels,
      ariSpectral,
      ariKmeans,
      solveMs,
      errorKey: null,
    });
  } catch (err) {
    const isIsolated = err instanceof Error && /isolated|cô lập/i.test(err.message);
    if (!isIsolated) {
      console.error('Spectral clustering error:', err);
    }
    updateState({
      result: null,
      kmLabels: null,
      ariSpectral: null,
      ariKmeans: null,
      solveMs: 0,
      errorKey: 'errIsolated',
    });
  }
}

function activeLabelsForScene() {
  const { stage, colorMode, result, kmLabels, dataset } = state;
  if (stage === 0 || stage === 1) {
    return colorMode === 'truth' ? dataset.labels : null;
  }
  if (colorMode === 'kmeans' && kmLabels) return kmLabels;
  if (colorMode === 'truth') return dataset.labels;
  return result ? result.labels : null;
}

function renderSpectrum() {
  const dict = I18N[state.lang];
  spectrumBarsEl.textContent = '';

  const eigs = state.result ? state.result.eigenvalues : [];
  const khat = state.result ? state.result.khat : 2;
  const count = Math.min(10, eigs.length);

  eigengapBadgeEl.textContent = `${dict.eigengapLabel} ${count > 0 ? khat : '—'}`;
  autoKBtn.textContent = `Auto k̂ = ${Math.max(2, Math.min(6, khat))}`;

  if (count === 0) return;

  const slice = eigs.slice(0, count);
  const maxVal = Math.max(1e-6, ...slice);

  for (let i = 0; i < count; i++) {
    const val = Math.max(0, slice[i]);
    const pct = Math.max(5, Math.round((val / maxVal) * 100));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fil-col';
    if (i < state.k) btn.classList.add('in-k');
    if (i === khat) btn.classList.add('is-gap');
    btn.title = `λ${i + 1} = ${val.toFixed(4)}`;
    btn.setAttribute('aria-label', `Set K = ${Math.max(2, Math.min(6, i + 1))}, λ${i + 1} = ${val.toFixed(3)}`);

    const fill = document.createElement('span');
    fill.className = 'fil-bar';
    fill.style.height = `${pct}%`;

    const idx = document.createElement('span');
    idx.className = 'fil-idx';
    idx.textContent = String(i + 1);

    btn.appendChild(fill);
    btn.appendChild(idx);
    btn.addEventListener('click', () => {
      const nextK = Math.max(2, Math.min(6, i + 1));
      kSlider.value = String(nextK);
      updateState({ k: nextK });
      refreshAll();
    });
    spectrumBarsEl.appendChild(btn);
  }
}

function syncDisplayControls(dict) {
  const { profile, hudScale, deviceMode, ratioMode, orientationMode, displayOpen } = state;
  const pct = `${Math.round(hudScale * 100)}%`;

  scaleResetBtn.textContent = pct;
  hudScaleVal.textContent = pct;
  hudScaleSlider.value = String(Math.round(hudScale * 100));

  const devNames = {
    auto: dict.optAuto,
    desktop: dict.optDesktop,
    tablet: dict.optTablet,
    phone: dict.optPhone,
  };
  const prefix = profile.isFramed ? `${profile.ratioKey} · ${devNames[profile.device]}` : `${dict.optAuto} · ${profile.ratioKey}`;
  displayBtn.textContent = prefix.toUpperCase();
  displayBtn.setAttribute('aria-expanded', String(displayOpen));
  displayPopover.classList.toggle('hidden', !displayOpen);

  document.getElementById('lblDisplayTitle').textContent = dict.displayTitle;
  document.getElementById('lblHudScale').textContent = dict.hudScaleLabel;
  document.getElementById('lblRatio').textContent = dict.ratioLabel;
  document.getElementById('lblDevice').textContent = dict.deviceLabel;
  document.getElementById('lblOrient').textContent = dict.orientLabel;
  popScaleReset.textContent = dict.resetScale;

  document.querySelectorAll('[data-ratio-opt]').forEach((btn) => {
    const opt = btn.dataset.ratioOpt;
    if (opt === 'auto') btn.textContent = dict.optAuto;
    btn.classList.toggle('active', opt === ratioMode);
  });
  document.querySelectorAll('[data-device-opt]').forEach((btn) => {
    const opt = btn.dataset.deviceOpt;
    btn.textContent = devNames[opt];
    btn.classList.toggle('active', opt === deviceMode);
  });
  document.querySelectorAll('[data-orient-opt]').forEach((btn) => {
    const opt = btn.dataset.orientOpt;
    if (opt === 'auto') btn.textContent = dict.optAuto;
    if (opt === 'landscape') btn.textContent = dict.optLandscape;
    if (opt === 'portrait') btn.textContent = dict.optPortrait;
    btn.classList.toggle('active', opt === orientationMode);
  });

  const orientLabel = profile.orientation === 'portrait' ? dict.optPortrait : dict.optLandscape;
  displayMetaEl.textContent = `${profile.frameW}×${profile.frameH} · ${profile.ratioKey} ${devNames[profile.device]} (${orientLabel}) · ${Math.round(profile.effectiveScale * 100)}%`;
}

function syncUI() {
  const dict = I18N[state.lang];
  const st = dict.stages[state.stage];
  document.documentElement.lang = state.lang;

  brandTextEl.textContent = dict.brand;
  hudToggleEl.textContent = state.hudHidden ? dict.showHud : dict.hideHud;
  hudRestoreEl.textContent = dict.showHud;
  appEl.classList.toggle('hud-hidden', state.hudHidden);
  hudRestoreEl.classList.toggle('hidden', !state.hudHidden);
  document.querySelectorAll('.hud-layer').forEach((el) => {
    el.inert = state.hudHidden;
  });

  syncDisplayControls(dict);

  // Editorial stage copy
  stageKickerEl.textContent = st.kicker;
  headPrefixEl.textContent = st.headPrefix;
  headEmEl.textContent = st.headEm;
  stageFormulaEl.textContent = state.stage === 1 && state.affinity === 'knn' ? st.formulaKnn : st.formula;
  stageDescEl.textContent = state.stage === 3 && state.variant !== 'njw' ? st.nonNjwNote : st.desc;

  // Status banner
  statusBannerEl.classList.remove('hidden', 'error');
  if (state.errorKey) {
    statusBannerEl.textContent = dict[state.errorKey];
    statusBannerEl.classList.add('error');
  } else if (state.result && state.result.components > 1) {
    statusBannerEl.textContent = dict.warnDisconnected(state.result.components);
  } else {
    statusBannerEl.classList.add('hidden');
  }

  // Timeline stepper & progress line
  timelineProgressEl.style.width = `${(state.stage / 4) * 100}%`;
  stepperEl.querySelectorAll('.tl-node').forEach((btn) => {
    const idx = Number(btn.dataset.stage);
    const lbl = btn.querySelector('.tl-label');
    if (lbl) lbl.textContent = `${dict.stages[idx].num} ${dict.stages[idx].short}`;
    btn.classList.toggle('active', idx === state.stage);
    btn.classList.toggle('passed', idx < state.stage);
  });

  langToggleEl.querySelectorAll('[data-lang]').forEach((el) => {
    el.classList.toggle('active', el.dataset.lang === state.lang);
  });

  // Labels
  document.getElementById('lblControls').textContent = dict.controlsLabel;
  document.getElementById('lblNoise').textContent = dict.noise;
  document.getElementById('lblSamples').textContent = dict.samples;
  document.getElementById('toolObserve').textContent = dict.modeObserve;
  document.getElementById('toolPaint').textContent = dict.modePaint;
  resetBtn.textContent = dict.reset;
  document.getElementById('lblClustersK').textContent = dict.clustersK;
  document.getElementById('lblSpectrum').textContent = dict.spectrumTitle;
  document.getElementById('spectrumHint').textContent = dict.spectrumHint;
  footerLeftEl.textContent = dict.footerLeft;

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.textContent = dict.presets[btn.dataset.preset];
    btn.classList.toggle('active', btn.dataset.preset === state.preset);
  });
  document.querySelectorAll('[data-variant]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.variant === state.variant);
  });
  document.querySelectorAll('[data-affinity]').forEach((btn) => {
    btn.textContent = btn.dataset.affinity === 'rbf' ? dict.affRbf : dict.affKnn;
    btn.classList.toggle('active', btn.dataset.affinity === state.affinity);
  });
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === state.tool);
  });
  document.querySelectorAll('[data-color]').forEach((btn) => {
    const mode = btn.dataset.color;
    if (mode === 'spectral') btn.textContent = dict.colorSpectral;
    if (mode === 'kmeans') btn.textContent = dict.colorKmeans;
    if (mode === 'truth') btn.textContent = dict.colorTruth;
    btn.classList.toggle('active', mode === state.colorMode);
  });

  // Slider values
  noiseVal.textContent = state.noise.toFixed(2);
  samplesVal.textContent = String(state.dataset.points.length);
  sigmaVal.textContent = state.sigma.toFixed(2);
  knnVal.textContent = String(state.nNeighbors);
  kVal.textContent = String(state.k);
  sigmaRow.classList.toggle('hidden', state.affinity !== 'rbf');
  knnRow.classList.toggle('hidden', state.affinity !== 'knn');

  // Hero ARI metrics
  const fmtAri = (v) => (v === null || Number.isNaN(v) ? '—' : v.toFixed(2));
  const showKmPrimary = state.colorMode === 'kmeans';
  const mainAri = showKmPrimary ? state.ariKmeans : state.ariSpectral;
  const altAri = showKmPrimary ? state.ariSpectral : state.ariKmeans;
  const altName = showKmPrimary ? dict.vsSpec : dict.vsKm;
  const compCount = state.result ? state.result.components : '—';
  const timeText = state.result ? `${state.solveMs} ms` : '—';

  lblAriMainEl.textContent = `${dict.ariLabel} · ${(showKmPrimary ? dict.vsKm : dict.vsSpec).toUpperCase()}`;
  ariPrimaryEl.textContent = fmtAri(mainAri);
  ariSecondaryLineEl.textContent = `vs ${altName} ${fmtAri(altAri)} · ${compCount} ${dict.compUnit} · ${timeText}`;

  ariPrimaryEl.classList.remove('warn', 'neutral');
  if (mainAri === null) ariPrimaryEl.classList.add('neutral');
  else if (mainAri < 0.7) ariPrimaryEl.classList.add('warn');

  // Canvas cursor & contextual hint
  const isEmbedStage = state.stage === 2 || state.stage === 3;
  const canPaintHere = !isEmbedStage || state.dataset.points.length < state.k + 2;
  const isPaint = state.tool === 'paint' && canPaintHere;
  fieldCanvas.classList.toggle('paint-mode', isPaint);
  const is3D = isEmbedStage && state.k >= 3;
  if (state.dataset.points.length < state.k + 2) {
    canvasHintEl.textContent = dict.emptyCanvasHint;
    canvasHintEl.classList.remove('hidden');
  } else if (isPaint) {
    canvasHintEl.textContent = dict.paintHint;
    canvasHintEl.classList.remove('hidden');
  } else if (is3D) {
    canvasHintEl.textContent = dict.orbitHint;
    canvasHintEl.classList.remove('hidden');
  } else {
    canvasHintEl.classList.add('hidden');
  }

  renderSpectrum();
}

function pushSceneToRenderer() {
  renderer.setScene({
    stage: state.stage,
    points: state.dataset.points,
    labels: activeLabelsForScene(),
    W: state.result ? state.result.W : null,
    U: state.result ? state.result.U : null,
    T: state.result ? state.result.T : null,
    k: state.k,
    variant: state.variant,
    hudHidden: state.hudHidden,
    profile: state.profile,
  });
}

function refreshAll() {
  computeModel();
  syncUI();
  pushSceneToRenderer();
}

// HUD Scale & Display Profile event bindings
scaleDownBtn.addEventListener('click', () => setHudScale(state.hudScale - HUD_SCALE_STEP));
scaleUpBtn.addEventListener('click', () => setHudScale(state.hudScale + HUD_SCALE_STEP));
scaleResetBtn.addEventListener('click', () => setHudScale(HUD_SCALE_DEFAULT));
popScaleReset.addEventListener('click', () => setHudScale(HUD_SCALE_DEFAULT));
hudScaleSlider.addEventListener('input', () => setHudScale(Number(hudScaleSlider.value) / 100));

displayBtn.addEventListener('click', () => {
  updateState({ displayOpen: !state.displayOpen });
  syncUI();
});
displayCloseBtn.addEventListener('click', () => {
  updateState({ displayOpen: false });
  syncUI();
});

document.querySelectorAll('[data-ratio-opt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    updateState({ ratioMode: btn.dataset.ratioOpt });
    applyViewportProfile();
    syncUI();
    pushSceneToRenderer();
  });
});

document.querySelectorAll('[data-device-opt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    updateState({ deviceMode: btn.dataset.deviceOpt });
    applyViewportProfile();
    syncUI();
    pushSceneToRenderer();
  });
});

document.querySelectorAll('[data-orient-opt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    updateState({ orientationMode: btn.dataset.orientOpt });
    applyViewportProfile();
    syncUI();
    pushSceneToRenderer();
  });
});

window.addEventListener('resize', () => {
  applyViewportProfile();
  syncUI();
  pushSceneToRenderer();
});

// Close Display popover on outside click
document.addEventListener('pointerdown', (e) => {
  if (!state.displayOpen) return;
  if (displayPopover.contains(e.target) || displayBtn.contains(e.target)) return;
  updateState({ displayOpen: false });
  syncUI();
});

// Core controls bindings
stepperEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.tl-node');
  if (!btn) return;
  updateState({ stage: Number(btn.dataset.stage) });
  syncUI();
  pushSceneToRenderer();
});

langToggleEl.addEventListener('click', () => {
  updateState({ lang: state.lang === 'vi' ? 'en' : 'vi' });
  syncUI();
});

function toggleHud() {
  updateState({ hudHidden: !state.hudHidden, displayOpen: false });
  syncUI();
  pushSceneToRenderer();
}
hudToggleEl.addEventListener('click', toggleHud);
hudRestoreEl.addEventListener('click', toggleHud);

railCollapseEl.addEventListener('click', () => {
  const collapsed = controlsBlockEl.classList.toggle('collapsed');
  collapseGlyphEl.textContent = collapsed ? '+' : '−';
  railCollapseEl.setAttribute('aria-expanded', String(!collapsed));
});

document.getElementById('presetGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-preset]');
  if (!btn) return;
  const preset = btn.dataset.preset;
  const ds = generatePreset(preset, state.nSamples, state.noise, state.seed);
  sigmaSlider.value = String(ds.suggestedSigma);
  knnSlider.value = String(ds.suggestedKnn);
  kSlider.value = String(ds.defaultK);
  updateState({
    preset,
    dataset: ds,
    sigma: ds.suggestedSigma,
    nNeighbors: ds.suggestedKnn,
    k: ds.defaultK,
    tool: preset === 'custom' ? 'paint' : state.tool,
  });
  refreshAll();
});

noiseSlider.addEventListener('input', () => {
  const noise = Number(noiseSlider.value);
  const ds =
    state.preset === 'custom'
      ? state.dataset
      : generatePreset(state.preset, state.nSamples, noise, state.seed);
  updateState({ noise, dataset: ds });
  refreshAll();
});

samplesSlider.addEventListener('input', () => {
  const nSamples = Number(samplesSlider.value);
  const ds =
    state.preset === 'custom'
      ? state.dataset
      : generatePreset(state.preset, nSamples, state.noise, state.seed);
  updateState({ nSamples, dataset: ds });
  refreshAll();
});

document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    updateState({ tool: btn.dataset.tool });
    syncUI();
  });
});

resetBtn.addEventListener('click', () => {
  const ds = generatePreset(state.preset, state.nSamples, state.noise, state.seed);
  updateState({ dataset: ds });
  refreshAll();
});

document.querySelectorAll('[data-variant]').forEach((btn) => {
  btn.addEventListener('click', () => {
    updateState({ variant: btn.dataset.variant });
    refreshAll();
  });
});

document.querySelectorAll('[data-affinity]').forEach((btn) => {
  btn.addEventListener('click', () => {
    updateState({ affinity: btn.dataset.affinity });
    refreshAll();
  });
});

sigmaSlider.addEventListener('input', () => {
  updateState({ sigma: Number(sigmaSlider.value) });
  refreshAll();
});

knnSlider.addEventListener('input', () => {
  updateState({ nNeighbors: Number(knnSlider.value) });
  refreshAll();
});

kSlider.addEventListener('input', () => {
  updateState({ k: Number(kSlider.value) });
  refreshAll();
});

autoKBtn.addEventListener('click', () => {
  if (!state.result) return;
  const nextK = Math.max(2, Math.min(6, state.result.khat));
  kSlider.value = String(nextK);
  updateState({ k: nextK });
  refreshAll();
});

document.querySelectorAll('[data-color]').forEach((btn) => {
  btn.addEventListener('click', () => {
    updateState({ colorMode: btn.dataset.color });
    syncUI();
    pushSceneToRenderer();
  });
});

// Canvas pointer interactions: Paint points or Orbit 3D sphere
let pointerDown = false;
let lastPointer = { x: 0, y: 0 };
let lastPaintTime = 0;

function dropPointsAt(clientX, clientY, sprayCount = 3) {
  if (state.dataset.points.length >= MAX_POINTS) return;
  const [cx, cy] = renderer.screenToDataCoords(clientX, clientY);
  const batch = [];
  for (let i = 0; i < sprayCount; i++) {
    if (state.dataset.points.length + batch.length >= MAX_POINTS) break;
    const jx = (Math.random() - 0.5) * 0.06;
    const jy = (Math.random() - 0.5) * 0.06;
    batch.push([
      Math.max(-0.96, Math.min(0.96, cx + jx)),
      Math.max(-0.96, Math.min(0.96, cy + jy)),
    ]);
  }
  if (batch.length === 0) return;
  const nextDataset = appendCustomPoints(state.dataset, batch, -1);
  updateState({ dataset: nextDataset });
  refreshAll();
}

fieldCanvas.addEventListener('pointerdown', (e) => {
  pointerDown = true;
  lastPointer = { x: e.clientX, y: e.clientY };
  fieldCanvas.setPointerCapture(e.pointerId);

  const shouldPaint = state.tool === 'paint' || e.shiftKey;
  const canPaintHere = (state.stage !== 2 && state.stage !== 3) || state.dataset.points.length < state.k + 2;
  if (shouldPaint && canPaintHere) {
    lastPaintTime = performance.now();
    dropPointsAt(e.clientX, e.clientY, 4);
  } else {
    renderer.setOrbiting(true);
    fieldCanvas.classList.add('dragging');
  }
});

fieldCanvas.addEventListener('pointermove', (e) => {
  if (!pointerDown) return;
  const dx = e.clientX - lastPointer.x;
  const dy = e.clientY - lastPointer.y;
  lastPointer = { x: e.clientX, y: e.clientY };

  const shouldPaint = state.tool === 'paint' || e.shiftKey;
  const canPaintHere = (state.stage !== 2 && state.stage !== 3) || state.dataset.points.length < state.k + 2;
  if (shouldPaint && canPaintHere) {
    const now = performance.now();
    if (now - lastPaintTime > 70) {
      lastPaintTime = now;
      dropPointsAt(e.clientX, e.clientY, 2);
    }
  } else {
    renderer.addOrbitDelta(dx, dy);
  }
});

function endPointer() {
  pointerDown = false;
  renderer.setOrbiting(false);
  fieldCanvas.classList.remove('dragging');
}
fieldCanvas.addEventListener('pointerup', endPointer);
fieldCanvas.addEventListener('pointercancel', endPointer);

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key >= '1' && e.key <= '5') {
    updateState({ stage: Number(e.key) - 1 });
    syncUI();
    pushSceneToRenderer();
  } else if (e.key === ' ') {
    if (e.target.closest && e.target.closest('button, [role="button"], select')) return;
    e.preventDefault();
    const nextMode = state.colorMode === 'spectral' ? 'kmeans' : 'spectral';
    updateState({ colorMode: nextMode });
    syncUI();
    pushSceneToRenderer();
  } else if (e.key === '-' || e.key === '_') {
    setHudScale(state.hudScale - HUD_SCALE_STEP);
  } else if (e.key === '=' || e.key === '+') {
    setHudScale(state.hudScale + HUD_SCALE_STEP);
  } else if (e.key === '0') {
    setHudScale(HUD_SCALE_DEFAULT);
  } else if (e.key === 'Escape' && state.displayOpen) {
    updateState({ displayOpen: false });
    syncUI();
  } else if (e.key.toLowerCase() === 'b') {
    updateState({ tool: state.tool === 'paint' ? 'observe' : 'paint' });
    syncUI();
  } else if (e.key.toLowerCase() === 'h') {
    toggleHud();
  } else if (e.key.toLowerCase() === 'l') {
    updateState({ lang: state.lang === 'vi' ? 'en' : 'vi' });
    syncUI();
  }
});

// Initial run
applyViewportProfile();
refreshAll();
