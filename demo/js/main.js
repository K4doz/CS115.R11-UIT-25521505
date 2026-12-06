import { SPECTRUM_SIZE } from './math.js';
import { solveScene } from './solve.js';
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

const MAX_POINTS = 4000; // the renderer has 4000 model particles: one per point at most
const DEFAULT_N = 400;
const K_MIN = 1;
const K_MAX = 20;
const BRUSH_R_MIN = 0.02;
const BRUSH_R_MAX = 0.3;
// v2: the default moved to 140%, so a scale saved under the old default must not override it
const SCALE_STORAGE_KEY = 'cs115_spectral_hud_scale_v2';

const clampK = (v) => Math.max(K_MIN, Math.min(K_MAX, Math.round(v)));
const clampBrushR = (v) => Math.round(Math.max(BRUSH_R_MIN, Math.min(BRUSH_R_MAX, v)) * 100) / 100;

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

const initialDataset = generatePreset('moons', DEFAULT_N, 0.06, 42);
const initialScale = loadSavedScale();
const initialProfile = resolveViewportProfile(window.innerWidth, window.innerHeight, {
  hudScale: initialScale,
});

let state = Object.freeze({
  lang: 'vi',
  stage: 0,
  preset: 'moons',
  noise: 0.06,
  nSamples: DEFAULT_N,
  seed: 42,
  tool: 'observe',
  brushRadius: 0.08,
  brushCount: 15,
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
  datasetVersion: 0,
  // last solver output; it belongs to dataset `resultVersion` (may lag while the worker runs)
  result: null,
  resultVersion: -1,
  resultPoints: null,
  kmLabels: null,
  ariSpectral: null,
  ariKmeans: null,
  solveMs: 0,
  errorKey: null,
  solving: false,
});

function updateState(patch) {
  state = Object.freeze({ ...state, ...patch });
  return state;
}

function setDataset(dataset, extra = {}) {
  updateState({ dataset, datasetVersion: state.datasetVersion + 1, ...extra });
}

// Undo/redo for brush strokes and Reset (whole datasets; they share point objects, so this is cheap).
const undoStack = [];
const redoStack = [];
const HISTORY_MAX = 60;

function rememberForUndo() {
  undoStack.push(state.dataset);
  if (undoStack.length > HISTORY_MAX) undoStack.shift();
  redoStack.length = 0;
}

function clearHistory() {
  undoStack.length = 0;
  redoStack.length = 0;
}

function stepHistory(from, to) {
  if (from.length === 0) return;
  to.push(state.dataset);
  setDataset(from.pop());
  refreshAll();
}

const isFresh = () => state.result !== null && state.resultVersion === state.datasetVersion;

// Same objects for the shared prefix: the current points are the solved ones plus/minus a few brush strokes.
function samePrefix(a, b) {
  if (!a || !b || a.length === 0 || b.length === 0) return false;
  const m = Math.min(a.length, b.length);
  return a[0] === b[0] && a[m - 1] === b[m - 1];
}
// While the worker catches up with a brush stroke, keep the previous colours/edges instead of flashing grey.
const isUsable = () => isFresh() || (state.result !== null && samePrefix(state.resultPoints, state.dataset.points));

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
const brushRowEl = document.getElementById('brushRow');
const brushRSlider = document.getElementById('brushRSlider');
const brushRVal = document.getElementById('brushRVal');
const brushNSlider = document.getElementById('brushNSlider');
const brushNVal = document.getElementById('brushNVal');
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
const undoBtn = document.getElementById('undoBtn');

const heroMetricEl = document.getElementById('heroMetric');
const ariPrimaryEl = document.getElementById('ariPrimary');
const lblAriMainEl = document.getElementById('lblAriMain');
const ariSecondaryLineEl = document.getElementById('ariSecondaryLine');
const spectrumBarsEl = document.getElementById('spectrumBars');
const eigengapBadgeEl = document.getElementById('eigengapBadge');

const renderer = createParticleRenderer(fieldCanvas, overlayCanvas);
const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

window.__SPECTRAL_DEMO__ = {
  isWebGL: () => renderer.isWebGL(),
  getProfile: () => state.profile,
  getState: () => state,
};

// ───────── Solver: Web Worker with a latest-wins queue (sync fallback) ─────────
let solveSeq = 0;
let worker = null;
let workerBusy = false;
let queuedRequest = null;
let lastRequest = null;
const pointsByVersion = new Map();

function onSolved(res) {
  workerBusy = false;
  if (queuedRequest && worker) {
    const next = queuedRequest;
    queuedRequest = null;
    workerBusy = true;
    worker.postMessage(next);
  }
  const latest = res.id === solveSeq;
  const resultPoints = pointsByVersion.get(res.version) ?? null;
  for (const v of pointsByVersion.keys()) if (v < res.version) pointsByVersion.delete(v);
  // An older answer for the same points still shows progress while dragging; for other points it is useless.
  if (!latest && res.version !== state.datasetVersion) return;
  const ok = !res.errorKey;
  updateState({
    result: ok
      ? {
          labels: res.labels,
          U: res.U,
          T: res.T,
          eigenvalues: res.eigenvalues,
          khat: res.khat,
          components: res.components,
          edges: res.edges,
        }
      : null,
    resultVersion: res.version,
    resultPoints,
    kmLabels: ok ? res.kmLabels : null,
    ariSpectral: ok ? res.ariSpectral : null,
    ariKmeans: ok ? res.ariKmeans : null,
    solveMs: ok ? res.solveMs : 0,
    solveSampled: ok ? res.sampled : 0,
    errorKey: res.errorKey,
    solving: !latest,
  });
  syncUI();
  pushSceneToRenderer();
}

try {
  worker = new Worker(new URL('./solver.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => onSolved(e.data);
  worker.onerror = (e) => {
    console.warn('Solver worker failed; solving on the main thread instead.', e.message || e);
    worker.terminate();
    worker = null;
    workerBusy = false;
    queuedRequest = null;
    if (lastRequest) onSolved(solveScene(lastRequest));
  };
} catch {
  worker = null;
}

function requestSolve() {
  const { dataset, datasetVersion, k, variant, affinity, sigma, nNeighbors, seed } = state;
  const req = {
    id: ++solveSeq,
    version: datasetVersion,
    points: dataset.points,
    labels: dataset.labels,
    k,
    variant,
    affinity,
    sigma,
    nNeighbors,
    seed,
  };
  lastRequest = req;
  pointsByVersion.set(datasetVersion, dataset.points);
  updateState({ solving: true });
  if (!worker) {
    onSolved(solveScene(req));
    return;
  }
  if (workerBusy) {
    queuedRequest = req;
    return;
  }
  workerBusy = true;
  worker.postMessage(req);
}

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

function activeLabelsForScene() {
  const { stage, colorMode, result, kmLabels, dataset } = state;
  if (colorMode === 'truth') return dataset.labels;
  if (stage === 0 || stage === 1 || !isUsable()) return null;
  if (colorMode === 'kmeans' && kmLabels) return kmLabels;
  return result.labels;
}

// ───────── Eigenvalue spectrum (same look as the slide deck's Spectrum) ─────────
const specBars = [];
const specGapLine = document.createElement('div');
specGapLine.className = 'spec-gapline';
const specGapLabel = document.createElement('span');
specGapLabel.className = 'spec-gaplabel mono';
specGapLine.appendChild(specGapLabel);
spectrumBarsEl.appendChild(specGapLine);

for (let i = 0; i < SPECTRUM_SIZE; i++) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fil-col';
  const fill = document.createElement('span');
  fill.className = 'fil-bar';
  const idx = document.createElement('span');
  idx.className = 'fil-idx';
  btn.append(fill, idx);
  btn.addEventListener('click', () => {
    const nextK = clampK(i + 1);
    kSlider.value = String(nextK);
    updateState({ k: nextK });
    refreshAll();
  });
  spectrumBarsEl.appendChild(btn);
  specBars.push({ btn, fill, idx });
}

function renderSpectrum() {
  const dict = I18N[state.lang];
  const eigs = state.result ? state.result.eigenvalues : [];
  const khat = state.result ? state.result.khat : null;
  const count = Math.min(SPECTRUM_SIZE, eigs.length);

  eigengapBadgeEl.textContent = `${dict.eigengapLabel} ${khat ?? '—'}`;
  autoKBtn.textContent = `Auto k̂ = ${khat ? clampK(khat) : '—'}`;
  spectrumBarsEl.classList.toggle('stale', state.solving || !isFresh());

  const maxVal = Math.max(1e-9, ...eigs.slice(0, count)) * 1.08;
  for (let i = 0; i < SPECTRUM_SIZE; i++) {
    const { btn, fill, idx } = specBars[i];
    const on = i < count;
    btn.classList.toggle('hidden', !on);
    if (!on) continue;
    const val = Math.max(0, eigs[i]);
    fill.style.height = `calc((100% - var(--lab-h)) * ${Math.max(0.03, val / maxVal).toFixed(4)})`;
    btn.classList.toggle('in-k', i < state.k);
    // fixed ticks at λ1, 5, 10, 15, 20; the current K gets a tick too unless it would touch one of them
    const tick = (j) => j === 0 || (j + 1) % 5 === 0;
    const labelled = tick(i) || (i + 1 === state.k && !tick(i - 1) && !tick(i + 1));
    idx.textContent = labelled ? `${i === 0 ? 'λ' : ''}${i + 1}` : '';
    idx.classList.toggle('is-k', i + 1 === state.k);
    btn.title = `λ${i + 1} = ${val.toFixed(4)}`;
    btn.setAttribute('aria-label', `K = ${i + 1}, λ${i + 1} = ${val.toFixed(3)}`);
  }

  const showGap = khat !== null && khat < count;
  specGapLine.classList.toggle('hidden', !showGap);
  if (showGap) {
    specGapLine.style.left = `${(khat / count) * 100}%`;
    specGapLabel.textContent = dict.gapLabel;
  }
}

// ───────── ARI count-up (ease-out quart, like the slides' <Count>) ─────────
const fmtAri = (v) => (v === null || Number.isNaN(v) ? '—' : (Math.abs(v) < 0.005 ? 0 : v).toFixed(2));
const ariAnim = { mode: null, target: undefined, shown: null, raf: 0 };

function showAri(target, mode) {
  const modeChanged = mode !== ariAnim.mode;
  if (!modeChanged && target === ariAnim.target) return;
  ariAnim.mode = mode;
  ariAnim.target = target;
  cancelAnimationFrame(ariAnim.raf);
  if (target === null || Number.isNaN(target)) {
    ariAnim.shown = null;
    ariPrimaryEl.textContent = '—';
    return;
  }
  const from = modeChanged || ariAnim.shown === null ? 0 : ariAnim.shown;
  if (reducedMotion) {
    ariAnim.shown = target;
    ariPrimaryEl.textContent = fmtAri(target);
    return;
  }
  const dur = modeChanged ? 1100 : 650;
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    ariAnim.shown = from + (target - from) * (1 - (1 - p) ** 4);
    ariPrimaryEl.textContent = fmtAri(ariAnim.shown);
    if (p < 1) ariAnim.raf = requestAnimationFrame(step);
  };
  ariPrimaryEl.textContent = fmtAri(from);
  ariAnim.raf = requestAnimationFrame(step);
}

function setHeadline(st) {
  if (st.headParts) {
    headPrefixEl.replaceChildren(
      ...st.headParts.map((part) => {
        const span = document.createElement('span');
        span.textContent = part.text;
        if (part.tone) span.className = `glow-em tone-${part.tone}`;
        return span;
      }),
    );
    headEmEl.textContent = '';
    headEmEl.hidden = true;
  } else {
    headPrefixEl.textContent = st.headPrefix;
    headEmEl.textContent = st.headEm;
    headEmEl.hidden = false;
  }
}

function syncDisplayControls(dict) {
  const { profile, hudScale, deviceMode, ratioMode, orientationMode, displayOpen } = state;
  const pct = `${Math.round(hudScale * 100)}%`;

  scaleResetBtn.textContent = `${pct} ▾`;
  renderScaleMenu(dict);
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

const canPaintNow = () => (state.stage !== 2 && state.stage !== 3) || state.dataset.points.length < state.k + 2;
const isFull = () => state.dataset.points.length >= MAX_POINTS;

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
  setHeadline(st);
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
  document.getElementById('lblBrushR').textContent = dict.brushRadius;
  document.getElementById('lblBrushN').textContent = dict.brushCount;
  document.getElementById('toolObserve').textContent = dict.modeObserve;
  document.getElementById('toolPaint').textContent = dict.modePaint;
  undoBtn.textContent = dict.undo;
  undoBtn.disabled = undoStack.length === 0;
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
  brushRowEl.classList.toggle('hidden', state.tool !== 'paint');
  brushRVal.textContent = state.brushRadius.toFixed(2);
  brushNVal.textContent = String(state.brushCount);

  // Hero ARI metrics
  const showKmPrimary = state.colorMode === 'kmeans';
  const mainAri = showKmPrimary ? state.ariKmeans : state.ariSpectral;
  const altAri = showKmPrimary ? state.ariSpectral : state.ariKmeans;
  const altName = showKmPrimary ? dict.vsSpec : dict.vsKm;
  const compCount = state.result ? state.result.components : '—';
  const timeText = state.solving ? dict.solving : state.result ? `${state.solveMs} ms` : '—';

  lblAriMainEl.textContent = `${dict.ariLabel} · ${(showKmPrimary ? dict.vsKm : dict.vsSpec).toUpperCase()}`;
  showAri(mainAri, state.colorMode);
  const sampledText = state.solveSampled ? ` · ${dict.sampledNote(state.solveSampled)}` : '';
  ariSecondaryLineEl.textContent = `vs ${altName} ${fmtAri(altAri)} · ${compCount} ${dict.compUnit} · ${timeText}${sampledText}`;
  heroMetricEl.classList.toggle('is-solving', state.solving);

  ariPrimaryEl.classList.remove('warn', 'neutral');
  if (mainAri === null) ariPrimaryEl.classList.add('neutral');
  else if (mainAri < 0.7) ariPrimaryEl.classList.add('warn');

  // Canvas cursor & contextual hint
  const isEmbedStage = state.stage === 2 || state.stage === 3;
  const isPaint = state.tool === 'paint' && canPaintNow();
  fieldCanvas.classList.toggle('paint-mode', isPaint);
  const is3D = isEmbedStage && state.k >= 3;
  if (state.dataset.points.length < state.k + 2) {
    canvasHintEl.textContent = dict.emptyCanvasHint;
    canvasHintEl.classList.remove('hidden');
  } else if (isPaint) {
    canvasHintEl.textContent = isFull() ? dict.maxPointsHint : dict.paintHint;
    canvasHintEl.classList.remove('hidden');
  } else if (is3D) {
    canvasHintEl.textContent = dict.orbitHint;
    canvasHintEl.classList.remove('hidden');
  } else {
    canvasHintEl.classList.add('hidden');
  }

  renderSpectrum();
  fitTopBar();
}

// Top bar at large HUD scales: first drop the brand, then give the timeline its own row.
const topSpineEl = document.querySelector('.top-spine');
const brandEl = document.querySelector('.brand');
const topLinksEl = document.querySelector('.top-links');
const editorialColEl = document.querySelector('.editorial-col');
const spectrumBlockEl = document.querySelector('.spectrum-block');
let topBarKey = '';
function fitTopBar() {
  const key = `${state.lang}|${state.profile.effectiveScale}|${appEl.clientWidth}|${state.profile.layoutMode}`;
  if (key === topBarKey) return;
  topBarKey = key;
  topSpineEl.classList.remove('spine-tight', 'spine-wrap');
  const gap = 12;
  const crowded = (a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const sameRow = ra.width > 0 && rb.width > 0 && ra.top < rb.bottom && rb.top < ra.bottom;
    return sameRow && ra.right + gap > rb.left;
  };
  // nowrap items overflow instead of overlapping, which pushes the scale buttons off the right edge
  const overflowing = () => topLinksEl.getBoundingClientRect().right > appEl.getBoundingClientRect().right - 8;
  const tooTight = () => crowded(brandEl, stepperEl) || crowded(stepperEl, topLinksEl) || overflowing();
  if (tooTight()) topSpineEl.classList.add('spine-tight');
  if (tooTight()) topSpineEl.classList.add('spine-wrap');

  // Blocks hanging from the top must start below the (unscaled, possibly two-row) bar.
  const topAnchored = state.profile.layoutMode === 'stacked' ? [spectrumBlockEl] : [editorialColEl];
  editorialColEl.style.top = '';
  spectrumBlockEl.style.top = '';
  const appTop = appEl.getBoundingClientRect().top;
  const clearY = topSpineEl.getBoundingClientRect().bottom - appTop + 14;
  for (const el of topAnchored) {
    if (el.getBoundingClientRect().top - appTop < clearY) el.style.top = `${Math.round(clearY)}px`;
  }
}

function pushSceneToRenderer() {
  const fresh = isFresh();
  renderer.setScene({
    stage: state.stage,
    points: state.dataset.points,
    labels: activeLabelsForScene(),
    edges: isUsable() ? state.result.edges : null,
    U: fresh ? state.result.U : null,
    T: fresh ? state.result.T : null,
    k: state.k,
    variant: state.variant,
    hudHidden: state.hudHidden,
    profile: state.profile,
  });
}

function refreshAll() {
  requestSolve();
  syncUI();
  pushSceneToRenderer();
}

// HUD Scale & Display Profile event bindings
scaleDownBtn.addEventListener('click', () => setHudScale(state.hudScale - HUD_SCALE_STEP));
scaleUpBtn.addEventListener('click', () => setHudScale(state.hudScale + HUD_SCALE_STEP));
// HUD scale drop-down on the readout
const scaleMenuEl = document.getElementById('scaleMenu');
const SCALE_PRESETS = [0.5, 0.75, 1, 1.25, 1.4, 1.6, 1.8, 2, 2.25, 2.5];
let scaleMenuOpen = false;

function setScaleMenu(open) {
  scaleMenuOpen = open;
  scaleMenuEl.classList.toggle('hidden', !open);
  scaleResetBtn.setAttribute('aria-expanded', String(open));
}

function renderScaleMenu(dict) {
  scaleMenuEl.replaceChildren(
    ...SCALE_PRESETS.map((v) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.role = 'menuitemradio';
      item.className = 'scale-item mono';
      const on = Math.abs(v - state.hudScale) < 0.001;
      item.setAttribute('aria-checked', String(on));
      item.classList.toggle('active', on);
      item.textContent = `${Math.round(v * 100)}%`;
      if (v === HUD_SCALE_DEFAULT) {
        const tag = document.createElement('span');
        tag.className = 'scale-tag';
        tag.textContent = dict.resetScale;
        item.append(tag);
      }
      item.addEventListener('click', () => {
        setScaleMenu(false);
        setHudScale(v);
      });
      return item;
    }),
  );
}

scaleResetBtn.addEventListener('click', () => setScaleMenu(!scaleMenuOpen));
document.addEventListener('pointerdown', (e) => {
  if (scaleMenuOpen && !scaleMenuEl.contains(e.target) && !scaleResetBtn.contains(e.target)) setScaleMenu(false);
});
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
  clearHistory();
  setDataset(ds, {
    preset,
    sigma: ds.suggestedSigma,
    nNeighbors: ds.suggestedKnn,
    k: ds.defaultK,
    tool: preset === 'custom' ? 'paint' : state.tool,
  });
  refreshAll();
});

noiseSlider.addEventListener('input', () => {
  const noise = Number(noiseSlider.value);
  if (state.preset === 'custom') {
    updateState({ noise });
    syncUI();
    return;
  }
  clearHistory();
  setDataset(generatePreset(state.preset, state.nSamples, noise, state.seed), { noise });
  refreshAll();
});

samplesSlider.addEventListener('input', () => {
  const nSamples = Number(samplesSlider.value);
  if (state.preset === 'custom') {
    updateState({ nSamples });
    syncUI();
    return;
  }
  clearHistory();
  setDataset(generatePreset(state.preset, nSamples, state.noise, state.seed), { nSamples });
  refreshAll();
});

function setTool(tool) {
  updateState({ tool });
  if (tool !== 'paint') renderer.setBrush(0, 0, state.brushRadius, false);
  syncUI();
}

document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => setTool(btn.dataset.tool));
});

undoBtn.addEventListener('click', () => stepHistory(undoStack, redoStack));

resetBtn.addEventListener('click', () => {
  rememberForUndo();
  setDataset(generatePreset(state.preset, state.nSamples, state.noise, state.seed));
  refreshAll();
});

function setBrushRadius(r) {
  const brushRadius = clampBrushR(r);
  brushRSlider.value = String(brushRadius);
  updateState({ brushRadius });
  if (hover.active) renderer.setBrush(hover.x, hover.y, brushRadius, true, isFull());
  syncUI();
}
brushRSlider.addEventListener('input', () => setBrushRadius(Number(brushRSlider.value)));
brushNSlider.addEventListener('input', () => {
  updateState({ brushCount: Number(brushNSlider.value) });
  syncUI();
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
  updateState({ k: clampK(Number(kSlider.value)) });
  refreshAll();
});

autoKBtn.addEventListener('click', () => {
  if (!state.result) return;
  const nextK = clampK(state.result.khat);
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

// ───────── Canvas: brush (each dab drops a round cluster) or 3D orbit ─────────
let pointerDown = false;
let lastPointer = { x: 0, y: 0 };
let stroke = null; // { label, x, y } of the last dab, in data units
const hover = { active: false, x: 0, y: 0 };

const wantsPaint = (e) => (state.tool === 'paint' || e.shiftKey) && canPaintNow();

/** Next free true label: every stroke is its own ground-truth cluster, so ARI stays meaningful. */
function nextStrokeLabel() {
  let maxLabel = -1;
  for (const l of state.dataset.labels) if (l > maxLabel) maxLabel = l;
  return maxLabel + 1;
}

function dabAt(clientX, clientY, label) {
  const room = MAX_POINTS - state.dataset.points.length;
  if (room <= 0) return;
  const [cx, cy] = renderer.screenToDataCoords(clientX, clientY);
  const R = state.brushRadius;
  const batch = [];
  for (let i = 0; i < Math.min(room, state.brushCount); i++) {
    const rr = R * Math.sqrt(Math.random()); // uniform over the disc
    const th = Math.random() * Math.PI * 2;
    batch.push([cx + rr * Math.cos(th), cy + rr * Math.sin(th)]);
  }
  setDataset(appendCustomPoints(state.dataset, batch, label));
  stroke = { label, x: cx, y: cy, carry: 0 };
  refreshAll();
}

/** Dragging deposits one dab's worth of points per brush diameter travelled (fractions carried over). */
function strokeTo(clientX, clientY) {
  const [px, py] = renderer.screenToDataCoords(clientX, clientY);
  const R = state.brushRadius;
  const dx = px - stroke.x;
  const dy = py - stroke.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  stroke.carry += (state.brushCount * dist) / (2 * R);
  const room = MAX_POINTS - state.dataset.points.length;
  const count = Math.min(room, Math.floor(stroke.carry));
  stroke.carry -= Math.floor(stroke.carry);
  const x0 = stroke.x;
  const y0 = stroke.y;
  stroke.x = px;
  stroke.y = py;
  if (count <= 0) return;
  const batch = [];
  for (let i = 0; i < count; i++) {
    const t = Math.random();
    const rr = R * Math.sqrt(Math.random());
    const th = Math.random() * Math.PI * 2;
    batch.push([x0 + dx * t + rr * Math.cos(th), y0 + dy * t + rr * Math.sin(th)]);
  }
  setDataset(appendCustomPoints(state.dataset, batch, stroke.label));
  refreshAll();
}

function updateBrushPreview(e) {
  const show = wantsPaint(e) && (e.pointerType === 'mouse' || pointerDown);
  hover.active = show;
  hover.x = e.clientX;
  hover.y = e.clientY;
  renderer.setBrush(e.clientX, e.clientY, state.brushRadius, show, isFull());
}

fieldCanvas.addEventListener('pointerdown', (e) => {
  pointerDown = true;
  lastPointer = { x: e.clientX, y: e.clientY };
  try {
    fieldCanvas.setPointerCapture(e.pointerId);
  } catch {
    // capture is a nicety (drags that leave the canvas); never let it block a dab
  }

  if (wantsPaint(e)) {
    updateBrushPreview(e);
    if (!isFull()) rememberForUndo(); // one undo step per stroke
    dabAt(e.clientX, e.clientY, nextStrokeLabel());
  } else {
    renderer.setOrbiting(true);
    fieldCanvas.classList.add('dragging');
  }
});

fieldCanvas.addEventListener('pointermove', (e) => {
  updateBrushPreview(e);
  if (!pointerDown) return;
  const dx = e.clientX - lastPointer.x;
  const dy = e.clientY - lastPointer.y;
  lastPointer = { x: e.clientX, y: e.clientY };

  if (wantsPaint(e)) {
    if (!stroke) {
      if (!isFull()) rememberForUndo();
      dabAt(e.clientX, e.clientY, nextStrokeLabel());
      return;
    }
    strokeTo(e.clientX, e.clientY); // same cluster as the dab that started the stroke
  } else {
    renderer.addOrbitDelta(dx, dy);
  }
});

function endPointer(e) {
  pointerDown = false;
  stroke = null;
  renderer.setOrbiting(false);
  fieldCanvas.classList.remove('dragging');
  if (e.pointerType !== 'mouse') {
    hover.active = false;
    renderer.setBrush(e.clientX, e.clientY, state.brushRadius, false);
  }
}
fieldCanvas.addEventListener('pointerup', endPointer);
fieldCanvas.addEventListener('pointercancel', endPointer);
fieldCanvas.addEventListener('pointerleave', (e) => {
  if (pointerDown) return;
  hover.active = false;
  renderer.setBrush(e.clientX, e.clientY, state.brushRadius, false);
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    const key = e.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) stepHistory(redoStack, undoStack);
      else stepHistory(undoStack, redoStack);
    }
    return;
  }
  if (e.altKey) return;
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
  } else if (e.key === '[') {
    setBrushRadius(state.brushRadius - 0.01);
  } else if (e.key === ']') {
    setBrushRadius(state.brushRadius + 0.01);
  } else if (e.key === 'Escape' && scaleMenuOpen) {
    setScaleMenu(false);
  } else if (e.key === 'Escape' && state.displayOpen) {
    updateState({ displayOpen: false });
    syncUI();
  } else if (e.key.toLowerCase() === 'b') {
    setTool(state.tool === 'paint' ? 'observe' : 'paint');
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
