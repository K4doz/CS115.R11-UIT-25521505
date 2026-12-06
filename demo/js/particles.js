/**
 * Authentic Flowbyte / @open-slide dual-canvas WebGL particle engine.
 * - Bottom WebGL canvas: 3,400 sub-pixel anti-aliased micro-particles (2,000 model + 1,400 ambient),
 *   additive blending (SRC_ALPHA, ONE) + 0.38 translucent trail fade + starlight twinkle.
 * - Top 2D overlay canvas: crisp dynamically fading affinity edges & 2D/3D axes/unit-sphere.
 * - Physics: dt-integrated 2nd-order underdamped spring (VX, VY), tangential swirl impulses,
 *   continuous travelling wave breathing at rest, and sinusoidal cosmic-wind ambient stream.
 */

import { computeStageBox } from './viewport.js';

// Up to 4000 data points; below 2000 points only the first 2000 model particles are used (jittered
// copies), the rest stay invisible so the look of the presets does not change.
const NM = 4000;
const NM_BASE = 2000;
const NA = 1400;
const NP = NM + NA;
const VIRT_H = 1080;

// 20 colours so K up to 20 never repeats a colour; first 10 match the slide deck's palette.
export const PALETTE = [
  [126, 166, 255], // Blue
  [255, 122, 89],  // Coral
  [122, 211, 164], // Mint
  [233, 180, 76],  // Amber
  [197, 140, 255], // Violet
  [95, 208, 224],  // Cyan
  [255, 143, 184], // Pink
  [168, 199, 106], // Olive
  [208, 212, 220], // Silver
  [255, 92, 92],   // Red
  [120, 128, 255], // Indigo
  [255, 196, 140], // Peach
  [64, 196, 150],  // Teal
  [232, 116, 222], // Magenta
  [150, 214, 255], // Sky
  [255, 232, 112], // Yellow
  [204, 156, 116], // Tan
  [124, 244, 206], // Aquamarine
  [255, 164, 64],  // Orange
  [176, 180, 255], // Lavender
];
const NONE = [205, 212, 228];
const GREY = [150, 166, 200];

const VS_PTS = `
attribute vec2 p;
attribute vec4 c;
attribute float z;
uniform vec2 uRes;
uniform float uScale;
varying vec4 vc;
varying vec2 vp;
varying float vz;
void main() {
  float sz = z * uScale;
  vc = c;
  vz = sz;
  vec2 phys = p * uScale;
  vp = vec2(phys.x, uRes.y - phys.y);
  gl_Position = vec4(phys.x / (uRes.x * 0.5) - 1.0, 1.0 - phys.y / (uRes.y * 0.5), 0.0, 1.0);
  gl_PointSize = ceil(sz) + 2.0;
}
`;

const FS_PTS = `
precision highp float;
varying vec4 vc;
varying vec2 vp;
varying float vz;
void main() {
  vec2 cov = clamp(vz * 0.5 + 0.5 - abs(gl_FragCoord.xy - vp), 0.0, min(1.0, vz));
  gl_FragColor = vec4(vc.rgb, vc.a * cov.x * cov.y);
}
`;

const VS_FADE = `
attribute vec2 q;
void main() {
  gl_Position = vec4(q, 0.0, 1.0);
}
`;

const FS_FADE = `
precision mediump float;
uniform float uAlpha;
void main() {
  gl_FragColor = vec4(7.0 / 255.0, 8.0 / 255.0, 12.0 / 255.0, uAlpha);
}
`;

function createRng(seed = 7) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function project3D(x, y, z, yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y2 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;
  return [x1, y2, z2];
}

function normalizeEmbeddingCoords(mat, isUnitSphere) {
  const n = mat.length;
  if (n === 0) return [];
  const cols = mat[0].length;
  let maxNorm = 1e-6;

  if (!isUnitSphere) {
    for (let i = 0; i < n; i++) {
      const a = mat[i][0] ?? 0;
      const b = mat[i][1] ?? 0;
      const c = cols >= 3 ? (mat[i][2] ?? 0) : 0;
      const r = Math.hypot(a, b, c);
      if (r > maxNorm) maxNorm = r;
    }
  } else {
    maxNorm = 1;
  }

  const scale = 0.84 / maxNorm;
  return mat.map((row) => [
    (row[0] ?? 0) * scale,
    (row[1] ?? 0) * scale,
    cols >= 3 ? (row[2] ?? 0) * scale : 0,
  ]);
}

function twinkle(t, ph) {
  const s = Math.sin(t * 0.9 + ph * 40);
  return 0.7 + 0.3 * s * s;
}

function createGLPipeline(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!gl || gl.isContextLost()) return null;

  const compile = (vsSrc, fsSrc) => {
    const vs = gl.createShader(gl.VERTEX_SHADER);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS) || !gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.detachShader(prog, vs);
    gl.detachShader(prog, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  };

  const progPts = compile(VS_PTS, FS_PTS);
  const progFade = compile(VS_FADE, FS_FADE);
  if (!progPts || !progFade) {
    if (progPts) gl.deleteProgram(progPts);
    if (progFade) gl.deleteProgram(progFade);
    return null;
  }

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const ptsBuf = gl.createBuffer();
  const data = new Float32Array(NP * 7);

  const loc = {
    aQ: gl.getAttribLocation(progFade, 'q'),
    uAlpha: gl.getUniformLocation(progFade, 'uAlpha'),
    aP: gl.getAttribLocation(progPts, 'p'),
    aC: gl.getAttribLocation(progPts, 'c'),
    aZ: gl.getAttribLocation(progPts, 'z'),
    uRes: gl.getUniformLocation(progPts, 'uRes'),
    uScale: gl.getUniformLocation(progPts, 'uScale'),
  };

  gl.enable(gl.BLEND);
  gl.clearColor(7 / 255, 8 / 255, 12 / 255, 1);

  return {
    resize(physW, physH) {
      gl.viewport(0, 0, physW, physH);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    draw(FX, FY, FR, FG, FB, FA, SZ, PH, t, physW, physH, uScale, trailAlpha) {
      gl.useProgram(progFade);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(loc.aQ);
      gl.vertexAttribPointer(loc.aQ, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(loc.uAlpha, trailAlpha);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(loc.aQ);

      for (let i = 0, o = 0; i < NP; i++, o += 7) {
        data[o] = FX[i];
        data[o + 1] = FY[i];
        data[o + 2] = FR[i] / 255;
        data[o + 3] = FG[i] / 255;
        data[o + 4] = FB[i] / 255;
        data[o + 5] = FA[i] * twinkle(t, PH[i]);
        data[o + 6] = SZ[i];
      }

      gl.useProgram(progPts);
      gl.uniform2f(loc.uRes, physW, physH);
      gl.uniform1f(loc.uScale, uScale);
      gl.bindBuffer(gl.ARRAY_BUFFER, ptsBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc.aP);
      gl.enableVertexAttribArray(loc.aC);
      gl.enableVertexAttribArray(loc.aZ);
      gl.vertexAttribPointer(loc.aP, 2, gl.FLOAT, false, 28, 0);
      gl.vertexAttribPointer(loc.aC, 4, gl.FLOAT, false, 28, 8);
      gl.vertexAttribPointer(loc.aZ, 1, gl.FLOAT, false, 28, 24);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, NP);
      gl.disableVertexAttribArray(loc.aP);
      gl.disableVertexAttribArray(loc.aC);
      gl.disableVertexAttribArray(loc.aZ);
    },
    dispose() {
      gl.deleteBuffer(quadBuf);
      gl.deleteBuffer(ptsBuf);
      gl.deleteProgram(progPts);
      gl.deleteProgram(progFade);
    },
  };
}

export function createParticleRenderer(fieldCanvas, overlayCanvas) {
  let glPipe = createGLPipeline(fieldCanvas);
  const c2d = glPipe ? null : fieldCanvas.getContext('2d', { alpha: false });
  const octx = overlayCanvas.getContext('2d');

  const onContextLost = (e) => {
    e.preventDefault();
    glPipe = null;
  };
  const onContextRestored = () => {
    glPipe = createGLPipeline(fieldCanvas);
    if (glPipe) glPipe.resize(physW, physH);
  };
  fieldCanvas.addEventListener('webglcontextlost', onContextLost);
  fieldCanvas.addEventListener('webglcontextrestored', onContextRestored);

  const r = createRng(7);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(r(), 1e-12))) * Math.cos(2 * Math.PI * r());

  const FX = new Float32Array(NP);
  const FY = new Float32Array(NP);
  const VX = new Float32Array(NP);
  const VY = new Float32Array(NP);
  const TX = new Float32Array(NP);
  const TY = new Float32Array(NP);
  const FR = new Float32Array(NP);
  const FG = new Float32Array(NP);
  const FB = new Float32Array(NP);
  const FA = new Float32Array(NP);
  const BX = new Float32Array(NP);
  const BY = new Float32Array(NP);
  const GX = new Float32Array(NP);
  const GY = new Float32Array(NP);
  const SPD = new Float32Array(NP);
  const PH = new Float32Array(NP);
  const SZ = new Float32Array(NP);
  const AMB = new Float32Array(NP);

  for (let i = 0; i < NP; i++) {
    BX[i] = r() * 2000;
    BY[i] = r() * VIRT_H;
    GX[i] = gauss();
    GY[i] = gauss();
    SPD[i] = r();
    PH[i] = r() * Math.PI * 2;
    SZ[i] = i < NM ? 2.0 + r() * 1.2 : 0.8 + r() * 1.1;
    AMB[i] = 0.03 + r() * 0.08;
    FX[i] = BX[i];
    FY[i] = BY[i];
    TX[i] = BX[i];
    TY[i] = BY[i];
    FR[i] = GREY[0];
    FG[i] = GREY[1];
    FB[i] = GREY[2];
    FA[i] = i < NM_BASE ? 0.25 : i < NM ? 0 : AMB[i];
  }

  let cssW = 1280;
  let cssH = 720;
  let physW = 1280;
  let physH = 720;
  let virtW = 1920;
  let uScale = 1;
  let stageBox = { cx: 1240, cy: 540, radius: 355 };

  let yaw = 0.55;
  let pitch = 0.34;
  let isUserOrbiting = false;
  let swirlPending = true;
  let edgeFade = 0;
  let axesFade = 0;
  // brush preview in virtual (1080-high) coordinates; r is in virtual px
  const brush = { visible: false, x: 0, y: 0, r: 0, full: false };

  let scene = {
    stage: 0,
    points: [],
    labels: null,
    uNorm: null,
    tNorm: null,
    edges: [],
    k: 2,
    variant: 'njw',
    hudHidden: false,
    profile: null,
  };

  function updateStageBox() {
    stageBox = computeStageBox(virtW, VIRT_H, scene.profile, scene.hudHidden);
  }

  function resize() {
    const rect = fieldCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    physW = Math.round(cssW * dpr);
    physH = Math.round(cssH * dpr);
    virtW = Math.max(1, (cssW / cssH) * VIRT_H);
    uScale = physH / VIRT_H;

    fieldCanvas.width = physW;
    fieldCanvas.height = physH;
    overlayCanvas.width = physW;
    overlayCanvas.height = physH;

    updateStageBox();
    if (glPipe) {
      glPipe.resize(physW, physH);
    } else if (c2d) {
      c2d.fillStyle = '#07080c';
      c2d.fillRect(0, 0, physW, physH);
    }
  }

  // Points appended by the brush or removed by undo keep the same objects for the shared prefix:
  // that is an edit of the current data, not a new dataset.
  function isEdit(prev, next) {
    if (!prev || !next || prev === next || prev.length === 0 || next.length === 0) return false;
    const m = Math.min(prev.length, next.length);
    return prev[0] === next[0] && prev[m - 1] === next[m - 1];
  }

  /** Particles whose point changed jump straight to it, so a brush dab shows up under the cursor at once. */
  function snapRemapped(nOld, nNew) {
    const { cx, cy, radius } = stageBox;
    const oldActive = Math.max(NM_BASE, nOld);
    const newActive = Math.min(NM, Math.max(NM_BASE, nNew));
    for (let i = 0; i < newActive; i++) {
      const jNew = i % nNew;
      if (nOld > 0 && i < oldActive && i % nOld === jNew) continue;
      const [dx, dy] = scene.points[jNew];
      const jit = i < nNew ? 0 : 4.5;
      const x = cx + dx * radius + GX[i] * jit;
      const y = cy - dy * radius + GY[i] * jit;
      FX[i] = x;
      FY[i] = y;
      TX[i] = x;
      TY[i] = y;
      VX[i] = 0;
      VY[i] = 0;
    }
  }

  function setScene(next) {
    const prevPoints = scene.points;
    const edit = isEdit(prevPoints, next.points);
    const shouldSwirl =
      next.stage !== scene.stage ||
      next.k !== scene.k ||
      next.variant !== scene.variant ||
      (next.points && next.points.length !== prevPoints.length && !edit);

    const uNorm = next.U ? normalizeEmbeddingCoords(next.U, false) : next.U === null ? null : scene.uNorm;
    const tNorm = next.T
      ? normalizeEmbeddingCoords(next.T, next.variant === 'njw')
      : next.T === null
        ? null
        : scene.tNorm;
    const edges = next.edges ?? [];

    scene = {
      ...scene,
      ...next,
      uNorm,
      tNorm,
      edges,
    };
    updateStageBox();
    if (shouldSwirl) swirlPending = true;
    // embedding stages place particles from U/T, not from the points; there is no brush there
    if (edit && next.points.length !== prevPoints.length && scene.stage !== 2 && scene.stage !== 3) {
      snapRemapped(prevPoints.length, next.points.length);
    }
  }

  function addOrbitDelta(dx, dy) {
    yaw += dx * 0.0075;
    pitch = Math.max(-1.25, Math.min(1.25, pitch + dy * 0.0075));
  }

  function setOrbiting(active) {
    isUserOrbiting = active;
  }

  function screenToDataCoords(clientX, clientY) {
    const rect = fieldCanvas.getBoundingClientRect();
    const vx = ((clientX - rect.left) / Math.max(1, rect.width)) * virtW;
    const vy = ((clientY - rect.top) / Math.max(1, rect.height)) * VIRT_H;
    // no clamping: anywhere on the canvas is a valid place to paint
    return [(vx - stageBox.cx) / stageBox.radius, -(vy - stageBox.cy) / stageBox.radius];
  }

  /** Brush preview at a client position; rData is the brush radius in data units. */
  function setBrush(clientX, clientY, rData, visible, full = false) {
    const rect = fieldCanvas.getBoundingClientRect();
    brush.visible = visible;
    brush.full = full;
    brush.x = ((clientX - rect.left) / Math.max(1, rect.width)) * virtW;
    brush.y = ((clientY - rect.top) / Math.max(1, rect.height)) * VIRT_H;
    brush.r = rData * stageBox.radius;
  }

  function drawBrush() {
    const { x, y, r, full } = brush;
    const rgb = full ? '255, 122, 89' : '143, 176, 255';
    octx.save();
    const g = octx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, 0.16)`);
    g.addColorStop(1, `rgba(${rgb}, 0.03)`);
    octx.fillStyle = g;
    octx.beginPath();
    octx.arc(x, y, r, 0, Math.PI * 2);
    octx.fill();
    octx.lineWidth = 1.4;
    octx.strokeStyle = `rgba(${rgb}, 0.85)`;
    octx.shadowColor = `rgba(${rgb}, 0.9)`;
    octx.shadowBlur = 10;
    octx.stroke();
    octx.shadowBlur = 0;
    octx.beginPath();
    octx.moveTo(x - 5, y);
    octx.lineTo(x + 5, y);
    octx.moveTo(x, y - 5);
    octx.lineTo(x, y + 5);
    octx.stroke();
    octx.restore();
  }

  function drawOverlay(is3D, showRing) {
    if (!octx) return;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, physW, physH);

    if (edgeFade < 0.008 && axesFade < 0.008 && !brush.visible) return;

    octx.setTransform(uScale, 0, 0, uScale, 0, 0);
    const { cx, cy, radius } = stageBox;
    const ringR = radius * 0.84;

    if (axesFade > 0.008) {
      octx.save();
      octx.lineWidth = 1.1;
      octx.strokeStyle = `rgba(255, 255, 255, ${(0.18 * axesFade).toFixed(3)})`;
      if (!is3D) {
        octx.beginPath();
        octx.moveTo(cx - radius * 0.96, cy);
        octx.lineTo(cx + radius * 0.96, cy);
        octx.moveTo(cx, cy - radius * 0.96);
        octx.lineTo(cx, cy + radius * 0.96);
        octx.stroke();

        if (showRing) {
          octx.setLineDash([8, 10]);
          octx.strokeStyle = `rgba(143, 176, 255, ${(0.28 * axesFade).toFixed(3)})`;
          octx.beginPath();
          octx.arc(cx, cy, ringR, 0, Math.PI * 2);
          octx.stroke();
        }
      } else {
        const axes = [
          [[-0.95, 0, 0], [0.95, 0, 0]],
          [[0, -0.95, 0], [0, 0.95, 0]],
          [[0, 0, -0.95], [0, 0, 0.95]],
        ];
        octx.beginPath();
        for (const [p0, p1] of axes) {
          const [x0, y0] = project3D(p0[0], p0[1], p0[2], yaw, pitch);
          const [x1, y1] = project3D(p1[0], p1[1], p1[2], yaw, pitch);
          octx.moveTo(cx + x0 * radius, cy - y0 * radius);
          octx.lineTo(cx + x1 * radius, cy - y1 * radius);
        }
        octx.stroke();

        if (showRing) {
          octx.setLineDash([6, 8]);
          octx.strokeStyle = `rgba(143, 176, 255, ${(0.24 * axesFade).toFixed(3)})`;
          const rings = [
            (a) => [Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0],
            (a) => [Math.cos(a) * 0.84, 0, Math.sin(a) * 0.84],
            (a) => [0, Math.cos(a) * 0.84, Math.sin(a) * 0.84],
          ];
          for (const fn of rings) {
            octx.beginPath();
            for (let s = 0; s <= 64; s++) {
              const a = (s / 64) * Math.PI * 2;
              const [vx, vy, vz] = fn(a);
              const [px, py] = project3D(vx, vy, vz, yaw, pitch);
              const sx = cx + px * radius;
              const sy = cy - py * radius;
              if (s === 0) octx.moveTo(sx, sy);
              else octx.lineTo(sx, sy);
            }
            octx.stroke();
          }
        }
      }
      octx.restore();
    }

    const n = scene.points.length;
    if (edgeFade > 0.008 && n > 1 && scene.edges.length > 0) {
      octx.save();
      octx.lineWidth = 1.0;
      octx.strokeStyle = `rgba(150, 172, 220, ${(0.18 * edgeFade).toFixed(3)})`;
      octx.beginPath();
      for (let e = 0; e < scene.edges.length; e++) {
        const [i, j] = scene.edges[e];
        if (i >= n || j >= n) continue;
        octx.moveTo(FX[i], FY[i]);
        octx.lineTo(FX[j], FY[j]);
      }
      octx.stroke();
      octx.restore();
    }

    if (brush.visible) drawBrush();
  }

  function render2DFallback(t, trailAlpha) {
    if (!c2d) return;
    c2d.setTransform(1, 0, 0, 1, 0, 0);
    c2d.globalCompositeOperation = 'source-over';
    c2d.fillStyle = `rgba(7, 8, 12, ${trailAlpha.toFixed(3)})`;
    c2d.fillRect(0, 0, physW, physH);
    c2d.setTransform(uScale, 0, 0, uScale, 0, 0);
    c2d.globalCompositeOperation = 'lighter';
    for (let i = 0; i < NP; i++) {
      const a = FA[i] * twinkle(t, PH[i]);
      if (a < 0.004) continue;
      c2d.fillStyle = `rgba(${FR[i] | 0},${FG[i] | 0},${FB[i] | 0},${a.toFixed(3)})`;
      const z = SZ[i];
      c2d.fillRect(FX[i] - z * 0.5, FY[i] - z * 0.5, z, z);
    }
    c2d.globalCompositeOperation = 'source-over';
  }

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let rafId = 0;
  let lastNow = performance.now();

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    const t = now * 0.001;

    const isEmbedStage = scene.stage === 2 || scene.stage === 3;
    const is3D = isEmbedStage && scene.k >= 3;
    const isCollapsedT = scene.stage === 3 && scene.variant === 'njw';

    if (is3D && !isUserOrbiting && !reducedMotion) {
      yaw += dt * 0.28;
    }

    const n = scene.points.length;
    const { cx, cy, radius } = stageBox;
    const activeCoords =
      scene.stage === 2 && scene.uNorm
        ? scene.uNorm
        : scene.stage === 3 && scene.tNorm
          ? scene.tNorm
          : null;

    const kc = reducedMotion ? 1 : 1 - Math.exp(-dt * 2.8);
    const ke = reducedMotion ? 1 : 1 - Math.exp(-dt * 2.2);
    const wrapW = virtW + 120;
    const doSwirl = swirlPending && !reducedMotion;
    swirlPending = false;

    const active = Math.min(NM, Math.max(NM_BASE, n));
    for (let i = 0; i < NP; i++) {
      const isModel = i < active;
      const spare = i >= active && i < NM;
      let tx = 0;
      let ty = 0;
      let rgb = GREY;
      let ta = AMB[i];

      if (!isModel || n === 0) {
        const flowT = reducedMotion ? 0 : t;
        tx = ((((BX[i] * (wrapW / 2000) - (12 + 26 * SPD[i]) * flowT) % wrapW) + wrapW) % wrapW) - 60;
        ty = BY[i] + 26 * Math.sin(tx * 0.0035 + flowT * 0.55 + PH[i]);
        if (isModel) {
          rgb = i % 4 === 0 ? PALETTE[0] : NONE;
          ta = 0.14;
        }
      } else {
        const j = i % n;
        const isAnchor = i < n;
        const jit = isAnchor ? 0 : isCollapsedT ? 5.6 : 4.5;
        let bx = cx;
        let by = cy;
        let depthBoost = 1;

        if (activeCoords && activeCoords[j]) {
          const [ex, ey, ez] = activeCoords[j];
          if (is3D) {
            const [px, py, pz] = project3D(ex, ey, ez, yaw, pitch);
            bx = cx + px * radius + GX[i] * jit;
            by = cy - py * radius + GY[i] * jit;
            depthBoost = 0.65 + 0.35 * ((pz + 1) * 0.5);
          } else {
            bx = cx + ex * radius + GX[i] * jit;
            by = cy - ey * radius + GY[i] * jit;
          }
        } else {
          const [dx, dy] = scene.points[j];
          bx = cx + dx * radius + GX[i] * jit;
          by = cy - dy * radius + GY[i] * jit;
        }

        if (reducedMotion) {
          tx = bx;
          ty = by;
        } else {
          tx = bx + 2.0 * Math.sin(t * 1.3 + PH[i]);
          ty = by + 2.0 * Math.cos(t * 1.1 + PH[i] * 1.7) + 2.5 * Math.sin(bx * 0.012 - t * 1.6);
        }

        rgb =
          scene.labels && scene.labels[j] !== undefined && scene.labels[j] >= 0
            ? PALETTE[scene.labels[j] % PALETTE.length]
            : NONE;

        if (isCollapsedT) {
          ta = (isAnchor ? 0.24 : 0.13) * depthBoost;
        } else {
          ta = (isAnchor ? 0.48 : 0.29) * depthBoost;
        }
      }

      if (spare) ta = 0;

      // Carry wrapping ambient targets across screen edges without streaking
      if (!doSwirl && (Math.abs(tx - TX[i]) > 400 || Math.abs(ty - TY[i]) > 400)) {
        FX[i] += tx - TX[i];
        FY[i] += ty - TY[i];
      }
      TX[i] = tx;
      TY[i] = ty;

      if (reducedMotion) {
        FX[i] = tx;
        FY[i] = ty;
        VX[i] = 0;
        VY[i] = 0;
      } else {
        const dx = tx - FX[i];
        const dy = ty - FY[i];
        if (doSwirl && isModel) {
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const cap = Math.min(dist, 480) / dist;
            const swirl = (SPD[i] - 0.5) * 1.25;
            VX[i] += -dy * cap * swirl;
            VY[i] += dx * cap * swirl;
          }
        }
        const omega = (isModel ? 4.2 : 2.8) * (0.75 + 0.55 * SPD[i]);
        const damp = 1.85 * omega;
        VX[i] += (dx * omega * omega - VX[i] * damp) * dt;
        VY[i] += (dy * omega * omega - VY[i] * damp) * dt;
        FX[i] += VX[i] * dt;
        FY[i] += VY[i] * dt;
      }

      FR[i] += (rgb[0] - FR[i]) * kc;
      FG[i] += (rgb[1] - FG[i]) * kc;
      FB[i] += (rgb[2] - FB[i]) * kc;
      FA[i] += (ta - FA[i]) * kc;
    }

    edgeFade += ((scene.stage === 1 && scene.edges.length > 0 ? 1 : 0) - edgeFade) * ke;
    axesFade += ((isEmbedStage ? 1 : 0) - axesFade) * ke;

    const trailAlpha = reducedMotion ? 1.0 : 0.38;
    if (glPipe) {
      glPipe.draw(FX, FY, FR, FG, FB, FA, SZ, PH, t, physW, physH, uScale, trailAlpha);
    } else {
      render2DFallback(t, trailAlpha);
    }

    drawOverlay(is3D, isCollapsedT);
    rafId = requestAnimationFrame(tick);
  }

  resize();
  window.addEventListener('resize', resize);
  rafId = requestAnimationFrame(tick);

  return {
    setScene,
    resize,
    addOrbitDelta,
    setOrbiting,
    screenToDataCoords,
    setBrush,
    isWebGL: () => glPipe !== null,
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      fieldCanvas.removeEventListener('webglcontextlost', onContextLost);
      fieldCanvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (glPipe) glPipe.dispose();
    },
  };
}
