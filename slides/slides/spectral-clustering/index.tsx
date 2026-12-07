import {
  type DesignSystem,
  type Page,
  type SlideMeta,
  type SlideTransition,
  Step,
  Steps,
  useIsActivePage,
  useSlidePageNumber,
} from '@open-slide/core';
import { type CSSProperties, Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import './assets/fonts/fonts.css';
import mathJson from './assets/math.json';
import kmeansImg from './assets/kmeans_moons.png';
import mincutImg from './assets/mincut.png';
import claudeLogo from './assets/logos/claude.svg';
import geminiLogo from './assets/logos/gemini.svg';
import repoQr from '@assets/Repo_qrcode_static.png';
import slidesQr from '@assets/Slides_qrcode_vi.png';
import demoQr from '@assets/Demo_qrcode_static.png';
import scenesJson from './assets/scenes.json';

// Data: code/experiments/07_slide_scenes.py (scenes.json); formulas: KaTeX -> MathML, rendered natively (math.json).

export const design: DesignSystem = {
  palette: { bg: '#07080c', text: '#ece9e4', accent: '#8fb0ff' },
  fonts: {
    display: '"Newsreader", Cambria, Georgia, serif',
    body: '"Be Vietnam Pro", "Segoe UI", system-ui, sans-serif',
  },
  typeScale: { hero: 168, body: 34 },
  radius: 14,
};

const c = {
  soft: '#b9bdc8',
  muted: '#7c8291',
  dim: '#454a57',
  rule: 'rgba(255,255,255,0.10)',
  blue: '#7ea6ff',
  red: '#ff7a59',
  green: '#7ad3a4',
};
const mono = '"JetBrains Mono", Consolas, ui-monospace, monospace';
const PAD = 120;

type Curve = { x: number[]; y: (number | null)[] };
type DataSet = { xy: number[][]; y: number[]; k: number; n: number; d: number };
type Scenes = {
  n: number;
  moons: number[][];
  U: number[][];
  T: number[][];
  H: number[][];
  Uorigin: number[];
  Torigin: number[];
  Horigin: number[];
  y: number[];
  km: number[];
  njw: number[];
  edges: number[][];
  ari: { km: number; njw: number };
  spectrum: { Blobs: number[]; Moons: number[] };
  sens: {
    rbf: Curve;
    knn: Curve;
    varied: { unnormalized: Curve; shi_malik: Curve; njw: Curve };
  };
  eigengap: Record<string, { k: number; khat42: number; ok: number; runs: number }>;
  table: Record<string, number>;
  time: Record<string, number>;
  ds: Record<string, DataSet>;
  verify: Record<string, [number, number]>;
  circ: { xy: number[][]; y: number[]; runs: { sigma: number; labels: number[]; ari: number }[] };
};
const S = scenesJson as unknown as Scenes;
const math = mathJson as Record<string, string>;
const DATASETS = ['Blobs', 'Varied', 'Aniso', 'Moons', 'Circles', 'Iris', 'Wine', 'Digits'];

// ───────────────────────── motion ─────────────────────────
const EASE = 'cubic-bezier(0.4, 0, 0, 1)';
export const transition: SlideTransition = {
  duration: 650,
  // open-slide drops opacity from exit keyframes unless this is set
  throughBackground: true,
  exit: {
    duration: 450,
    easing: EASE,
    keyframes: [
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      { opacity: 0, transform: 'translate3d(0, -24px, 0)' },
    ],
  },
  enter: {
    duration: 650,
    easing: EASE,
    keyframes: [
      { opacity: 0, transform: 'translate3d(0, 18px, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
  },
};

const stagger = Array.from(
  { length: 12 },
  (_, i) => `.stg > :nth-child(${i + 1}) { animation-delay: ${(0.2 + 0.12 * i).toFixed(2)}s; }`,
).join('\n');
const css = `
  .mx math { display: inline math; math-style: normal; font-family: "Latin Modern Math", "Cambria Math", math; }
  .mx annotation { display: none; }
  @keyframes rv-in { from { opacity: 0; transform: translate3d(0, 34px, 0); } }
  @keyframes fade-in { from { opacity: 0; } }
  @keyframes pop-in { from { opacity: 0; transform: scale(0.9); } }
  @keyframes line-in { from { opacity: 0; transform: translate3d(-10px, 0, 0); } }
  @keyframes grow-y { from { transform: scaleY(0); } }
  @keyframes grow-x { from { transform: scaleX(0); } }
  @keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  @keyframes blink { 50% { opacity: 0; } }
  .stg > *, .rv { animation: rv-in 1.1s ${EASE} both; }
  ${stagger}
  .fi { animation: fade-in 1s ${EASE} both; }
  .pop { animation: pop-in 0.9s ${EASE} both; }
  .tin { animation: line-in 0.5s ${EASE} both; }
  .gy { transform-box: fill-box; transform-origin: 50% 100%; animation: grow-y 1.5s ${EASE} both; }
  .gx { transform-origin: 0 50%; animation: grow-x 1.6s ${EASE} both; }
  .draw { stroke-dasharray: 1; animation: draw 2.2s ${EASE} both; }
  .cur { animation: blink 1s steps(2) infinite; }
  [data-osd-step] > * { transition: opacity 0.9s ${EASE}, transform 1s ${EASE}; }
  [data-osd-step="pending"] > * { opacity: 0; transform: translate3d(0, 34px, 0); }
  [data-still] * { animation: none !important; transition: none !important; }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
`;
// Soft glow in the colour of the element (hex colours only; the accent var gets its rgb).
const glow = (color: string, r = 28, a = '66') =>
  `0 0 ${r}px ${color.startsWith('#') ? color + a : 'rgba(143,176,255,0.4)'}`;
const NUM = '"Instrument Serif", "Newsreader", serif'; // digits & symbols only: no Vietnamese glyphs
const delay = (s: number): CSSProperties => ({ animationDelay: `${s}s` });
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Number that counts up from 0 when its page becomes active (ease-out quart).
const Count = ({ to, digits = 0, wait = 0.6, dur = 1.6 }: { to: number; digits?: number; wait?: number; dur?: number }) => {
  const active = useIsActivePage();
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = (v: number) => (Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v).toFixed(digits);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!active || reduced()) {
      el.textContent = fmt(to);
      return;
    }
    const t0 = performance.now() + wait * 1000;
    let raf = 0;
    const tick = (now: number) => {
      const k = clamp01((now - t0) / (dur * 1000));
      el.textContent = fmt(to * (1 - (1 - k) ** 4));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    el.textContent = fmt(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, to, digits, wait, dur]);
  return <span ref={ref}>{fmt(to)}</span>;
};

// How many <Step>s inside the returned ref are revealed (drives step-dependent scenes).
const useRevealed = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const count = () => setN(el.querySelectorAll('[data-osd-step="revealed"]').length);
    count();
    const mo = new MutationObserver(count);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ['data-osd-step'] });
    return () => mo.disconnect();
  }, []);
  return [ref, n] as const;
};
// Invisible click targets: each one is one "next" press that changes the scene.
const Clicks = ({ n }: { n: number }) => (
  <Steps>
    {Array.from({ length: n }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length list
      <Step key={i}>
        <span />
      </Step>
    ))}
  </Steps>
);

// Adjusted Rand index (pair counting), used live on the evaluation slide.
const contingency = (a: number[], b: number[]) => {
  const t = Array.from({ length: Math.max(...a) + 1 }, () => new Array<number>(Math.max(...b) + 1).fill(0));
  a.forEach((v, i) => {
    t[v][b[i]]++;
  });
  return t;
};
const ari = (a: number[], b: number[]) => {
  const t = contingency(a, b);
  const c2 = (x: number) => (x * (x - 1)) / 2;
  const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
  const sij = sum(t.flat().map(c2));
  const sa = sum(t.map((row) => c2(sum(row))));
  const sb = sum(t[0].map((_, j) => c2(sum(t.map((row) => row[j])))));
  const e = (sa * sb) / c2(a.length);
  return (sij - e) / ((sa + sb) / 2 - e);
};
if (Math.abs(ari(S.y, S.km) - S.ari.km) > 0.01) console.warn('ARI self-check failed', ari(S.y, S.km), S.ari.km);

// ───────────────────────── particle field ─────────────────────────
// One field for the whole deck: 2000 "model" particles draw the current scene (data, curves,
// timelines), 1400 ambient ones drift behind everything. Positions live at module level, so every
// page continues from wherever the previous page left them. Motion is an exponential approach
// (fast - slow) with a per-particle speed, plus small waves; trails come from a translucent clear.

type Box = { x: number; y: number; w: number; h: number };
type Bg = {
  scene: 'drift' | 'cloud' | 'pts' | 'floor' | 'cube' | 'matrix';
  pts?: number[][]; // [0,1]^2, one per data point
  lab?: number[]; // colour by label
  box?: Box;
  edges?: boolean; // k-NN edges between the first S.n particles (Moons only)
  axes?: number[]; // origin in [0,1]^2 of the box
  ring?: boolean; // dashed unit circle around the origin
  frame?: boolean; // box outline
  burst?: { x: number; y: number }; // pts only: dense spray around this point
};

const NM = 2000;
const NA = 1400;
const NP = NM + NA;
const RIGHT: Box = { x: 1010, y: 190, w: 790, h: 790 };
const CUBE_BOX: Box = { x: 1060, y: 250, w: 680, h: 640 };
const MAT_BOX: Box = { x: 1120, y: 230, w: 640, h: 640 };
const KM_CARD: Box = { x: 1035, y: 240, w: 740, h: 600 };

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const r = rng(7);
const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());

const FX = new Float32Array(NP);
const FY = new Float32Array(NP);
const VX = new Float32Array(NP);
const VY = new Float32Array(NP);
const FR = new Float32Array(NP);
const FG = new Float32Array(NP);
const FB = new Float32Array(NP);
const FA = new Float32Array(NP);
const TX = new Float32Array(NP); // last target, to detect wrap-arounds
const TY = new Float32Array(NP);
const BX = new Float32Array(NP);
const BY = new Float32Array(NP);
const GX = new Float32Array(NP);
const GY = new Float32Array(NP);
const SPD = new Float32Array(NP);
const PH = new Float32Array(NP);
const SZ = new Float32Array(NP);
const AMB = new Float32Array(NP);
const CLOUD = new Float32Array(NM * 2);
for (let i = 0; i < NP; i++) {
  BX[i] = r() * 2000;
  BY[i] = r() * 1080;
  GX[i] = gauss();
  GY[i] = gauss();
  SPD[i] = r();
  PH[i] = r() * Math.PI * 2;
  SZ[i] = i < NM ? 2 + r() * 1.2 : 0.8 + r() * 1.1;
  AMB[i] = 0.03 + r() * 0.08;
  FX[i] = BX[i];
  FY[i] = BY[i];
  FR[i] = FG[i] = FB[i] = 160;
}
for (let i = 0; i < NM; i++) {
  CLOUD[2 * i] = 960 + GX[i] * 330;
  CLOUD[2 * i + 1] = 340 + GY[i] * 100;
}

type RGB = readonly [number, number, number];
const NONE: RGB = [205, 212, 228];
const GREY: RGB = [150, 166, 200];
const BLUE: RGB = [126, 166, 255];
const RED: RGB = [255, 122, 89];
const PAL: RGB[] = [
  BLUE,
  RED,
  [122, 211, 164],
  [233, 180, 76],
  [197, 140, 255],
  [95, 208, 224],
  [255, 143, 184],
  [168, 199, 106],
  [208, 212, 220],
  [255, 92, 92],
];
const hex = (p: RGB) => `#${p.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

// n^3 curve sampled by arc length, so particles spread evenly along it.
const CURVE = (() => {
  const m = 600;
  const pts: number[] = [];
  const len: number[] = [0];
  for (let j = 0; j <= m; j++) {
    const v = j / m;
    pts.push(CUBE_BOX.x + v * CUBE_BOX.w, CUBE_BOX.y + CUBE_BOX.h - v ** 3 * CUBE_BOX.h);
    if (j) len.push(len[j - 1] + Math.hypot(pts[2 * j] - pts[2 * j - 2], pts[2 * j + 1] - pts[2 * j - 1]));
  }
  const out = new Float32Array(2048);
  let j = 0;
  for (let q = 0; q < 1024; q++) {
    const want = (q / 1023) * len[m];
    while (j < m - 1 && len[j + 1] < want) j++;
    const u = (want - len[j]) / (len[j + 1] - len[j] || 1);
    out[2 * q] = pts[2 * j] + (pts[2 * j + 2] - pts[2 * j]) * u;
    out[2 * q + 1] = pts[2 * j + 1] + (pts[2 * j + 3] - pts[2 * j + 1]) * u;
  }
  return out;
})();

// Non-zeros of the Moons k-NN matrix W, rows/cols sorted by cluster then x: a block-diagonal band.
const NNZ = S.edges.length * 2;
const MATRIX = (() => {
  const order = Array.from({ length: S.n }, (_, i) => i).sort((a, b) => S.y[a] - S.y[b] || S.moons[a][0] - S.moons[b][0]);
  const rank = new Int32Array(S.n);
  order.forEach((p, q) => {
    rank[p] = q;
  });
  const ent = S.edges.flatMap(([a, b]) => [
    [rank[a], rank[b], S.y[a]],
    [rank[b], rank[a], S.y[b]],
  ]);
  return ent;
})();

type Comp = { pos: Float32Array; col: Float32Array; alpha: Float32Array };
const CACHE = new WeakMap<Bg, Comp>();
const compile = (sp: Bg): Comp => {
  const hit = CACHE.get(sp);
  if (hit) return hit;
  const pos = new Float32Array(NM * 2);
  const col = new Float32Array(NM * 3);
  const alpha = new Float32Array(NM);
  const b = sp.box ?? RIGHT;
  for (let i = 0; i < NM; i++) {
    let rgb: RGB = GREY;
    let a = 0.13;
    if (sp.scene === 'pts' && sp.pts) {
      const n = sp.pts.length;
      const j = i % n;
      const jit = i < n ? 0 : 4.5;
      pos[2 * i] = b.x + sp.pts[j][0] * b.w + GX[i] * jit;
      pos[2 * i + 1] = b.y + sp.pts[j][1] * b.h + GY[i] * jit;
      rgb = sp.lab ? PAL[sp.lab[j]] : NONE;
      a = i < n ? 0.5 : 0.4; // the data point itself brighter than its jittered copies, so it reads on a projector
      if (sp.burst) {
        const rr = 20 + 170 * Math.abs(GX[i]);
        pos[2 * i] = sp.burst.x + Math.cos(PH[i]) * rr * 1.7;
        pos[2 * i + 1] = sp.burst.y + Math.sin(PH[i]) * rr * 0.75;
        a = 0.4;
      }
    } else if (sp.scene === 'cloud') {
      pos[2 * i] = CLOUD[2 * i];
      pos[2 * i + 1] = CLOUD[2 * i + 1];
      const u = PH[i] / (2 * Math.PI);
      rgb = u < 0.7 ? NONE : u < 0.95 ? BLUE : RED;
      a = 0.2;
    } else if (sp.scene === 'floor') {
      const u = PH[i] / (2 * Math.PI);
      rgb = u < 0.5 ? BLUE : u < 0.86 ? NONE : RED;
      a = 0.45;
    } else if (sp.scene === 'cube') {
      rgb = i % 4 === 0 ? GREY : RED;
      a = i % 4 === 0 ? 0.16 : 0.3;
    } else if (sp.scene === 'matrix') {
      const [row, cl, lab] = MATRIX[Math.floor((i * MATRIX.length) / NM)];
      pos[2 * i] = MAT_BOX.x + ((cl + 0.5) / S.n) * MAT_BOX.w;
      pos[2 * i + 1] = MAT_BOX.y + ((row + 0.5) / S.n) * MAT_BOX.h;
      rgb = PAL[lab];
      a = 0.42;
    }
    col.set(rgb, 3 * i);
    alpha[i] = a;
  }
  const out = { pos, col, alpha };
  CACHE.set(sp, out);
  return out;
};

// Target of particle i at time t, written to (_x, _y).
let _x = 0;
let _y = 0;
const target = (sp: Bg, cp: Comp, i: number, t: number) => {
  if (i >= NM || sp.scene === 'drift') {
    _x = ((((BX[i] - (12 + 26 * SPD[i]) * t) % 2000) + 2000) % 2000) - 40;
    _y = BY[i] + 26 * Math.sin(_x * 0.0035 + t * 0.55 + PH[i]);
    return;
  }
  if (sp.scene === 'floor') {
    _x = ((((BX[i] / 2000) * 2300 + (10 + 14 * SPD[i]) * t) % 2300) + 2300) % 2300 - 190;
    const h = 70 + 300 * Math.exp(-(((_x - 960) / 480) ** 2));
    _y = 1092 - Math.abs(GY[i]) * h * 0.5 + 6 * Math.sin(_x * 0.006 + t * 0.6 + PH[i]);
    return;
  }
  if (sp.scene === 'cube') {
    const s = (BX[i] / 2000 + 0.035 * (0.7 + 0.6 * SPD[i]) * t) % 1;
    if (i % 4 === 0) {
      _x = CUBE_BOX.x + s * CUBE_BOX.w + GX[i] * 3;
      _y = CUBE_BOX.y + CUBE_BOX.h - s * CUBE_BOX.h * 0.12 + GY[i] * 3;
    } else {
      const q = Math.min(1023, Math.floor(s * 1024));
      _x = CURVE[2 * q] + GX[i] * 7;
      _y = CURVE[2 * q + 1] + GY[i] * 7;
    }
    return;
  }
  const bx = cp.pos[2 * i];
  const by = cp.pos[2 * i + 1];
  if (sp.scene === 'cloud') {
    _x = bx + 10 * Math.sin(t * 0.45 + PH[i]);
    _y = by + 8 * Math.cos(t * 0.4 + PH[i] * 1.7);
    return;
  }
  const w = sp.scene === 'matrix' ? 0.6 : 2;
  _x = bx + w * Math.sin(t * 1.3 + PH[i]);
  _y = by + w * Math.cos(t * 1.1 + PH[i] * 1.7) + (sp.scene === 'pts' ? 2.5 * Math.sin(bx * 0.012 - t * 1.6) : 0);
};

const field = {
  prev: null as Bg | null,
  edge: 0,
  axes: 0,
  edgeSp: null as Bg | null,
  axesSp: null as Bg | null,
};

const advance = (sp: Bg, t: number, dt: number) => {
  const step = Math.min(0.05, Math.max(0, dt));
  const cp = compile(sp);
  const same = field.prev === sp;
  field.prev = sp;
  if (sp.edges) field.edgeSp = sp;
  if (sp.axes || sp.frame) field.axesSp = sp;
  const kc = 1 - Math.exp(-step * 2.6);
  for (let i = 0; i < NP; i++) {
    target(sp, cp, i, t);
    // a flowing target wrapped around the screen: carry the particle with it instead of flying across
    if (same && (Math.abs(_x - TX[i]) > 400 || Math.abs(_y - TY[i]) > 400)) {
      FX[i] += _x - TX[i];
      FY[i] += _y - TY[i];
    }
    TX[i] = _x;
    TY[i] = _y;
    const dx = _x - FX[i];
    const dy = _y - FY[i];
    const m = i < NM;
    if (!same && m) {
      // gentle tangential swirl impulse on scene change so particles curve organically like Flowbyte
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const cap = Math.min(dist, 480) / dist;
        const swirl = (SPD[i] - 0.5) * 1.1;
        VX[i] += -dy * cap * swirl;
        VY[i] += dx * cap * swirl;
      }
    }
    const omega = (m ? 4.2 : 2.8) * (0.75 + 0.55 * SPD[i]);
    const damp = 1.85 * omega;
    VX[i] += (dx * omega * omega - VX[i] * damp) * step;
    VY[i] += (dy * omega * omega - VY[i] * damp) * step;
    FX[i] += VX[i] * step;
    FY[i] += VY[i] * step;
    FR[i] += ((m ? cp.col[3 * i] : GREY[0]) - FR[i]) * kc;
    FG[i] += ((m ? cp.col[3 * i + 1] : GREY[1]) - FG[i]) * kc;
    FB[i] += ((m ? cp.col[3 * i + 2] : GREY[2]) - FB[i]) * kc;
    FA[i] += ((m ? cp.alpha[i] : AMB[i]) - FA[i]) * kc;
  }
  const ke = 1 - Math.exp(-step * 2.2);
  field.edge += ((sp.edges ? 1 : 0) - field.edge) * ke;
  field.axes += ((sp.axes || sp.frame ? 1 : 0) - field.axes) * ke;
};

type Buf = { X: Float32Array; Y: Float32Array; R: Float32Array; G: Float32Array; B: Float32Array; A: Float32Array };
const LIVE: Buf = { X: FX, Y: FY, R: FR, G: FG, B: FB, A: FA };

// Axes, ring and k-NN edges. Under trails a line settles at ~2.6x its alpha, so overlays use m = 2.6.
const drawLines = (ctx: CanvasRenderingContext2D, sp: Bg, f: Buf, edge: number, axes: number, m: number) => {
  const axSp = sp.axes || sp.frame ? sp : field.axesSp;
  if (axes > 0.01 && axSp) {
    const b = axSp.box ?? (axSp.scene === 'cube' ? CUBE_BOX : axSp.scene === 'matrix' ? MAT_BOX : RIGHT);
    ctx.strokeStyle = `rgba(255,255,255,${0.085 * axes * m})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (axSp.frame) ctx.rect(b.x, b.y, b.w, b.h);
    if (axSp.axes) {
      const ox = b.x + axSp.axes[0] * b.w;
      const oy = b.y + axSp.axes[1] * b.h;
      ctx.moveTo(b.x - 20, oy);
      ctx.lineTo(b.x + b.w + 20, oy);
      ctx.moveTo(ox, b.y - 20);
      ctx.lineTo(ox, b.y + b.h + 20);
    }
    ctx.stroke();
    if (axSp.axes && axSp.ring) {
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.arc(b.x + axSp.axes[0] * b.w, b.y + axSp.axes[1] * b.h, 0.5 * b.w, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  const edSp = sp.edges ? sp : field.edgeSp;
  if (edge > 0.01 && edSp?.edges && edSp.pts?.length === S.n) {
    ctx.strokeStyle = `rgba(150,172,220,${0.075 * edge * m})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, q] of S.edges) {
      ctx.moveTo(f.X[a], f.Y[a]);
      ctx.lineTo(f.X[q], f.Y[q]);
    }
    ctx.stroke();
  }
};

const twinkle = (t: number, i: number) => 0.7 + 0.3 * Math.sin(t * 0.9 + PH[i] * 40) ** 2;

// Canvas 2D path: thumbnails, and the live fallback when WebGL is missing.
const render = (ctx: CanvasRenderingContext2D, s: number, t: number, sp: Bg, f: Buf, edge: number, axes: number, trails: boolean) => {
  const m = trails ? 1 : 2.6; // a still particle under trails settles at ~2.6x its alpha
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = trails ? 'rgba(7,8,12,0.38)' : '#07080c';
  ctx.fillRect(0, 0, 1920, 1080);
  drawLines(ctx, sp, f, edge, axes, m);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < NP; i++) {
    const a = f.A[i] * m * twinkle(t, i);
    if (a < 0.004) continue;
    ctx.fillStyle = `rgba(${f.R[i] | 0},${f.G[i] | 0},${f.B[i] | 0},${a.toFixed(3)})`;
    const z = SZ[i];
    ctx.fillRect(f.X[i] - z / 2, f.Y[i] - z / 2, z, z);
  }
  ctx.globalCompositeOperation = 'source-over';
};

// WebGL path for the live field: one draw call for all particles instead of thousands of fillRects.
// Each point is a box of side SZ[i] with exact pixel coverage, so it matches fillRect's antialiasing.
const VS = `attribute vec2 p; attribute vec4 c; attribute float z;
varying vec4 vc; varying vec2 vp; varying float vz;
void main() {
  vc = c; vz = z; vp = vec2(p.x, 1080.0 - p.y);
  gl_Position = vec4(p.x / 960.0 - 1.0, 1.0 - p.y / 540.0, 0.0, 1.0);
  gl_PointSize = ceil(z) + 2.0;
}`;
const FS = `precision highp float;
varying vec4 vc; varying vec2 vp; varying float vz;
void main() {
  vec2 cov = clamp(vz * 0.5 + 0.5 - abs(gl_FragCoord.xy - vp), 0.0, min(1.0, vz));
  gl_FragColor = vec4(vc.rgb, vc.a * cov.x * cov.y);
}`;
const VS_FADE = 'attribute vec2 q; void main() { gl_Position = vec4(q, 0.0, 1.0); }';
const FS_FADE = 'precision mediump float; void main() { gl_FragColor = vec4(7.0, 8.0, 12.0, 0.38 * 255.0) / 255.0; }';

type GLField = { draw: (f: Buf, t: number) => void };
const makeGL = (cv: HTMLCanvasElement): GLField | 'lost' | null => {
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  if (gl.isContextLost()) return 'lost';
  const prog = (vs: string, fs: string) => {
    const pr = gl.createProgram() as WebGLProgram;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const sh = gl.createShader(type) as WebGLShader;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(pr, sh);
    }
    gl.linkProgram(pr);
    return pr;
  };
  const pts = prog(VS, FS);
  const fade = prog(VS_FADE, FS_FADE);
  if (!gl.getProgramParameter(pts, gl.LINK_STATUS) || !gl.getProgramParameter(fade, gl.LINK_STATUS)) return null;
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const buf = gl.createBuffer();
  const data = new Float32Array(NP * 7);
  const aQ = gl.getAttribLocation(fade, 'q');
  const aP = gl.getAttribLocation(pts, 'p');
  const aC = gl.getAttribLocation(pts, 'c');
  const aZ = gl.getAttribLocation(pts, 'z');
  gl.viewport(0, 0, 1920, 1080);
  gl.enable(gl.BLEND);
  gl.clearColor(7 / 255, 8 / 255, 12 / 255, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return {
    draw: (f, t) => {
      // trails: translucent clear toward the background
      gl.useProgram(fade);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(aQ);
      gl.vertexAttribPointer(aQ, 2, gl.FLOAT, false, 0, 0);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(aQ);
      for (let i = 0, o = 0; i < NP; i++, o += 7) {
        data[o] = f.X[i];
        data[o + 1] = f.Y[i];
        data[o + 2] = f.R[i] / 255;
        data[o + 3] = f.G[i] / 255;
        data[o + 4] = f.B[i] / 255;
        data[o + 5] = f.A[i] * twinkle(t, i);
        data[o + 6] = SZ[i];
      }
      gl.useProgram(pts);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(aP);
      gl.enableVertexAttribArray(aC);
      gl.enableVertexAttribArray(aZ);
      gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 28, 0);
      gl.vertexAttribPointer(aC, 4, gl.FLOAT, false, 28, 8);
      gl.vertexAttribPointer(aZ, 1, gl.FLOAT, false, 28, 24);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // additive, like 'lighter'
      gl.drawArrays(gl.POINTS, 0, NP);
      gl.disableVertexAttribArray(aP);
      gl.disableVertexAttribArray(aC);
      gl.disableVertexAttribArray(aZ);
    },
  };
};

// Thumbnails: the scene's resting frame, computed without touching the live field.
const SNAP: Buf = {
  X: new Float32Array(NP),
  Y: new Float32Array(NP),
  R: new Float32Array(NP),
  G: new Float32Array(NP),
  B: new Float32Array(NP),
  A: new Float32Array(NP),
};
const drawStill = (ctx: CanvasRenderingContext2D, s: number, sp: Bg) => {
  const cp = compile(sp);
  for (let i = 0; i < NP; i++) {
    target(sp, cp, i, 0);
    SNAP.X[i] = _x;
    SNAP.Y[i] = _y;
    const m = i < NM;
    SNAP.R[i] = m ? cp.col[3 * i] : GREY[0];
    SNAP.G[i] = m ? cp.col[3 * i + 1] : GREY[1];
    SNAP.B[i] = m ? cp.col[3 * i + 2] : GREY[2];
    SNAP.A[i] = m ? cp.alpha[i] : AMB[i];
  }
  render(ctx, s, 0, sp, SNAP, sp.edges ? 1 : 0, sp.axes || sp.frame ? 1 : 0, false);
};

// Persistent singleton particle engine shared by every page (both WebGL/2D particles and axes/edges overlay).
// Mounted in the stage *under* the page wrappers so slide transitions only animate text/UI while particles flow continuously.
type SharedEngine = {
  cv: HTMLCanvasElement;
  overlay: HTMLCanvasElement;
  octx: CanvasRenderingContext2D | null;
  gl: GLField | null;
  c2d: CanvasRenderingContext2D | null;
  hosts: HTMLElement[];
  counts: Map<HTMLElement, number>;
  bg: Bg | null;
  raf: number;
  last: number;
  hadLines: boolean;
};
let SHARED: SharedEngine | null = null;

const makeCanvas = (attr: 'particleField' | 'particleOverlay') => {
  const cv = document.createElement('canvas');
  cv.dataset[attr] = '';
  cv.width = 1920;
  cv.height = 1080;
  Object.assign(cv.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  });
  return cv;
};

const shared = (): SharedEngine => {
  if (!SHARED) {
    // a hot reload re-runs this module: drop previous canvases
    for (const old of document.querySelectorAll('canvas[data-particle-field], canvas[data-particle-overlay]')) {
      old.remove();
    }
    const cv = makeCanvas('particleField');
    const overlay = makeCanvas('particleOverlay');
    const g = makeGL(cv);
    const gl = g === 'lost' ? null : g;
    const c2d = gl ? null : cv.getContext('2d');
    if (c2d) {
      c2d.fillStyle = '#07080c';
      c2d.fillRect(0, 0, 1920, 1080);
    }
    const eng: SharedEngine = {
      cv,
      overlay,
      octx: overlay.getContext('2d'),
      gl,
      c2d,
      hosts: [],
      counts: new Map(),
      bg: null,
      raf: 0,
      last: performance.now(),
      hadLines: true,
    };
    cv.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      eng.gl = null;
      const fallback = makeCanvas('particleField');
      if (eng.cv.parentElement) eng.cv.parentElement.replaceChild(fallback, eng.cv);
      eng.cv = fallback;
      eng.c2d = fallback.getContext('2d');
    });
    SHARED = eng;
  }
  return SHARED;
};

const mountToActiveHost = (sh: SharedEngine) => {
  // Prune any detached hosts (e.g. Player unmounted on Esc)
  sh.hosts = sh.hosts.filter((h) => h.isConnected && (sh.counts.get(h) ?? 0) > 0);
  const host = sh.hosts[sh.hosts.length - 1];
  if (!host) return false;
  if (host.firstChild !== sh.cv) host.insertBefore(sh.cv, host.firstChild);
  if (sh.cv.nextSibling !== sh.overlay) host.insertBefore(sh.overlay, sh.cv.nextSibling);
  return true;
};

const ensureLoop = (sh: SharedEngine) => {
  if (sh.raf) return;
  sh.last = performance.now();
  const tick = (now: number) => {
    if (!mountToActiveHost(sh) || !sh.bg) {
      sh.raf = 0;
      return;
    }
    const dt = Math.min(0.2, Math.max(0, (now - sh.last) / 1000));
    sh.last = now;
    const sp = sh.bg;
    advance(sp, now / 1000, dt);
    if (sh.gl) {
      sh.gl.draw(LIVE, now / 1000);
      const want = field.edge > 0.01 || field.axes > 0.01;
      if (sh.octx && (want || sh.hadLines)) {
        sh.octx.clearRect(0, 0, 1920, 1080);
        if (want) drawLines(sh.octx, sp, LIVE, field.edge, field.axes, 2.6);
      }
      sh.hadLines = want;
    } else if (sh.c2d) {
      render(sh.c2d, 1, now / 1000, sp, LIVE, field.edge, field.axes, true);
    }
    sh.raf = requestAnimationFrame(tick);
  };
  sh.raf = requestAnimationFrame(tick);
};

const FieldCanvas = ({ bg, active }: { bg: Bg; active: boolean }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const bgRef = useRef(bg);
  bgRef.current = bg;
  const wasLive = useRef(false);

  // Sync scene target immediately on step/slide change without restarting RAF
  useLayoutEffect(() => {
    if (active && SHARED) SHARED.bg = bg;
  }, [active, bg]);

  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const root = cv.parentElement as HTMLElement;
    const stage = root.parentElement?.parentElement;
    if (!active) {
      if (wasLive.current) return;
      // outgoing page remounted inside the live stage: do not paint a static still over the live canvas
      if (SHARED && stage && (SHARED.cv.parentElement === stage || SHARED.hosts.includes(stage))) return;
      cv.width = 768;
      cv.height = 432;
      const ctx = cv.getContext('2d');
      if (ctx) drawStill(ctx, 0.4, bgRef.current);
      return;
    }
    wasLive.current = true;
    const host = stage && stage.offsetWidth === 1920 && stage.offsetHeight === 1080 ? stage : root;
    const sh = shared();
    sh.bg = bgRef.current;
    const prevCount = sh.counts.get(host) ?? 0;
    sh.counts.set(host, prevCount + 1);
    if (!sh.hosts.includes(host)) sh.hosts.push(host);
    mountToActiveHost(sh);
    ensureLoop(sh);
    return () => {
      const nextCount = (sh.counts.get(host) ?? 1) - 1;
      if (nextCount <= 0) {
        sh.counts.delete(host);
        sh.hosts = sh.hosts.filter((h) => h !== host);
        mountToActiveHost(sh);
      } else {
        sh.counts.set(host, nextCount);
      }
    };
  }, [active]);

  return (
    <canvas
      ref={ref}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    />
  );
};

// Scenes used by the pages (module constants: the field caches by identity).
const BG = {
  drift: { scene: 'drift' },
  cloud: { scene: 'cloud' },
  moons: { scene: 'pts', pts: S.moons },
  blobsRaw: { scene: 'pts', pts: S.ds.Blobs.xy },
  blobs: { scene: 'pts', pts: S.ds.Blobs.xy, lab: S.ds.Blobs.y },
  moonsKmAri: { scene: 'pts', pts: S.moons, lab: S.km, burst: { x: 400, y: 356 } },
  moonsEdges: { scene: 'pts', pts: S.moons, edges: true },
  moonsNjw: { scene: 'pts', pts: S.moons, lab: S.njw },
  U: { scene: 'pts', pts: S.U, lab: S.y, axes: S.Uorigin },
  T: { scene: 'pts', pts: S.T, lab: S.y, axes: S.Torigin, ring: true },
  H: { scene: 'pts', pts: S.H, lab: S.y, axes: S.Horigin },
  floor: { scene: 'floor' },
  cube: { scene: 'cube', axes: [0, 1], box: CUBE_BOX },
  matrix: { scene: 'matrix', frame: true, box: MAT_BOX },
} satisfies Record<string, Bg>;
const DS_BG: Bg[] = DATASETS.map((d) => ({ scene: 'pts', pts: S.ds[d].xy, lab: S.ds[d].y }));
const EVAL = [
  { name: 'Nhãn thật', lab: S.y },
  { name: 'K-means', lab: S.km },
  { name: 'NJW', lab: S.njw },
  { name: 'NJW, đổi tên hai nhãn', lab: S.njw.map((v) => 1 - v) },
];
const EVAL_BG: Bg[] = EVAL.map((e) => ({ scene: 'pts', pts: S.moons, lab: e.lab }));
const CIRC_BG: Bg[] = S.circ.runs.map((run) => ({ scene: 'pts', pts: S.circ.xy, lab: run.labels }));

// ───────────────────────── chrome & type ─────────────────────────

const pad2 = (n: number) => String(n).padStart(2, '0');

const Shell = ({ section, bg = BG.drift, children }: { section: string; bg?: Bg; children: ReactNode }) => {
  const { current, total } = useSlidePageNumber();
  const active = useIsActivePage();
  const label: CSSProperties = {
    position: 'absolute',
    fontFamily: mono,
    fontSize: 19,
    letterSpacing: '0.16em',
    textTransform: 'uppercase',
    color: c.muted,
  };
  return (
    <div
      data-still={active ? undefined : ''}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: 'transparent',
        color: 'var(--osd-text)',
        fontFamily: 'var(--osd-font-body)',
      }}
    >
      <style>{css}</style>
      <FieldCanvas bg={bg} active={active} />
      {children}
      <div style={{ ...label, left: PAD, top: 56 }}>
        <span style={{ color: 'var(--osd-accent)', textShadow: glow(c.blue, 12, 'cc') }}>●</span>&nbsp;&nbsp;{section}
      </div>
      <div style={{ ...label, right: PAD, top: 56 }}>
        <span style={{ color: 'var(--osd-text)' }}>{pad2(current)}</span> / {pad2(total)}
      </div>
      <div style={{ ...label, left: PAD, bottom: 52, color: c.dim }}>Spectral Clustering · CS115</div>
    </div>
  );
};

const Kicker = ({ children, color = 'var(--osd-accent)' }: { children: ReactNode; color?: string }) => (
  <div
    style={{
      fontFamily: mono,
      fontSize: 22,
      letterSpacing: '0.16em',
      textTransform: 'uppercase',
      color,
      display: 'flex',
      alignItems: 'center',
      gap: 18,
    }}
  >
    <span style={{ width: 44, height: 1, background: color, opacity: 0.8, boxShadow: glow(color, 10, 'cc') }} />
    {children}
  </div>
);

const Title = ({ children, size = 84, style }: { children: ReactNode; size?: number; style?: CSSProperties }) => (
  <h2
    style={{
      margin: '22px 0 0',
      fontFamily: 'var(--osd-font-display)',
      fontWeight: 400,
      fontSize: size,
      lineHeight: 1.08,
      letterSpacing: '-0.01em',
      ...style,
    }}
  >
    {children}
  </h2>
);

const Lsym = () => (
  <>
    <i>L</i>
    <sub>sym</sub>
  </>
);
const Lrw = () => (
  <>
    <i>L</i>
    <sub>rw</sub>
  </>
);

const Em = ({ children, color = 'var(--osd-accent)' }: { children: ReactNode; color?: string }) => (
  <em style={{ fontStyle: 'italic', color, textShadow: glow(color, 24, '55') }}>{children}</em>
);

const Body = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <p style={{ margin: '36px 0 0', fontSize: 34, lineHeight: 1.55, color: c.soft, ...style }}>{children}</p>
);

const Note = ({ children, style, className }: { children: ReactNode; style?: CSSProperties; className?: string }) => (
  <div className={className} style={{ fontFamily: mono, fontSize: 21, lineHeight: 1.6, color: c.muted, ...style }}>
    {children}
  </div>
);

const M = ({ k, size = 46, style, className }: { k: string; size?: number; style?: CSSProperties; className?: string }) => (
  // biome-ignore lint/security/noDangerouslySetInnerHtml: MathML generated offline from our own TeX
  <div className={`mx ${className ?? ''}`} style={{ fontSize: size, ...style }} dangerouslySetInnerHTML={{ __html: math[k] }} />
);

const Left = ({ children, width = 820, top = 200 }: { children: ReactNode; width?: number; top?: number }) => (
  <div className="stg" style={{ position: 'absolute', left: PAD, top, width }}>
    {children}
  </div>
);

const Big = ({ children, color, size = 190 }: { children: ReactNode; color: string; size?: number }) => (
  <div
    style={{
      fontFamily: NUM,
      fontSize: size,
      textShadow: glow(color, 48, '77'),
      lineHeight: 1,
      color,
      letterSpacing: '-0.02em',
      marginTop: 28,
      whiteSpace: 'nowrap',
    }}
  >
    {children}
  </div>
);

const Item = ({ n, children, size = 36 }: { n: string; children: ReactNode; size?: number }) => (
  <div
    style={{
      display: 'flex',
      gap: 36,
      alignItems: 'baseline',
      padding: '22px 0',
      borderTop: `1px solid ${c.rule}`,
      fontSize: size,
      lineHeight: 1.4,
    }}
  >
    <span
      style={{
        fontFamily: mono,
        fontSize: 22,
        color: 'var(--osd-accent)',
        minWidth: 40,
        textShadow: glow(c.blue, 12, '99'),
      }}
    >
      {n}
    </span>
    <span>{children}</span>
  </div>
);

// Roadmap: numbered nodes on one line (story spine).
type Act = { n: ReactNode; title: ReactNode; desc: ReactNode; color?: string; tag?: string };

// One act per click along a line; the strip slides left so the newest act stays in view (4 at a time).
const TL_SHOW = 4;
const Timeline = ({ acts, top }: { acts: Act[]; top: number }) => {
  const [ref, n] = useRevealed();
  const colW = (1920 - 2 * PAD) / TL_SHOW;
  const shift = Math.max(0, n - (TL_SHOW - 1));
  const go = `0.9s ${EASE}`;
  return (
    <div ref={ref} style={{ position: 'absolute', left: PAD, top, width: 1920 - 2 * PAD, height: 520 }}>
      <Clicks n={acts.length - 1} />
      <div style={{ position: 'absolute', inset: 0, transform: `translateX(${-shift * colW}px)`, transition: `transform ${go}` }}>
        <div style={{ position: 'absolute', left: 0, top: 71, width: acts.length * colW, height: 1, background: 'rgba(255,255,255,0.1)' }} />
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 70,
            width: acts.length * colW,
            height: 2,
            transformOrigin: '0 50%',
            transform: `scaleX(${(n * colW + 8) / (acts.length * colW)})`,
            transition: `transform ${go}`,
            background: `linear-gradient(90deg, ${acts.map((a) => a.color ?? c.blue).join(', ')})`,
            opacity: 0.7,
          }}
        />
        {acts.map((a, i) => {
          const col = a.color ?? c.blue;
          const on = i <= n && i >= shift;
          const now = i === n;
          return (
            <div
              key={`tl${i}`}
              style={{
                position: 'absolute',
                left: i * colW,
                top: 0,
                width: colW - 56,
                opacity: on ? 1 : 0,
                transform: i > n ? 'translate3d(0, 24px, 0)' : 'none',
                transition: `opacity 0.7s ${EASE}, transform ${go}`,
              }}
            >
              <div style={{ fontFamily: mono, fontSize: 17, letterSpacing: '0.16em', textTransform: 'uppercase', color: c.muted }}>
                Bước {i + 1}
              </div>
              <div
                style={{
                  marginTop: 36,
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  border: `2px solid ${col}`,
                  background: now ? col : 'var(--osd-bg)',
                  boxShadow: now ? glow(col, 22, 'aa') : 'none',
                  transition: `background 0.6s ${EASE}, box-shadow 0.6s ${EASE}`,
                }}
              />
              <h3
                style={{
                  fontFamily: 'var(--osd-font-display)',
                  fontWeight: 400,
                  fontSize: 44,
                  lineHeight: 1.05,
                  margin: '30px 0 0',
                  color: a.color ?? 'var(--osd-text)',
                }}
              >
                <span style={{ fontFamily: NUM, color: col, marginRight: 14 }}>{a.n}</span>
                {a.title}
              </h3>
              <p style={{ margin: '16px 0 0', fontSize: 25, lineHeight: 1.45, color: c.soft }}>{a.desc}</p>
              {a.tag && (
                <div
                  style={{
                    marginTop: 18,
                    display: 'inline-flex',
                    gap: 12,
                    alignItems: 'center',
                    fontFamily: mono,
                    fontSize: 17,
                    letterSpacing: '0.18em',
                    textTransform: 'uppercase',
                    color: col,
                    textShadow: `0 0 12px ${col}66`,
                  }}
                >
                  <i style={{ width: 9, height: 9, borderRadius: '50%', background: col, boxShadow: `0 0 10px ${col}, 0 0 22px ${col}88` }} />
                  {a.tag}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
const Roadmap = ({ acts, top, titleSize = 42 }: { acts: Act[]; top: number; titleSize?: number }) => (
  <div
    style={{
      position: 'absolute',
      left: PAD,
      right: PAD,
      top,
      display: 'grid',
      gridTemplateColumns: `repeat(${acts.length}, 1fr)`,
    }}
  >
    <div
      className="gx"
      style={{
        position: 'absolute',
        left: 35,
        right: 60,
        top: 34,
        height: 2,
        background: `linear-gradient(90deg, ${acts.map((a) => a.color ?? c.blue).join(', ')})`,
        opacity: 0.55,
        ...delay(0.35),
      }}
    />
    {acts.map((a, i) => {
      const col = a.color ?? c.blue;
      return (
        <div key={`act${i}`} className="rv" style={{ position: 'relative', paddingRight: 44, ...delay(0.5 + 0.14 * i) }}>
          <div
            style={{
              width: 70,
              height: 70,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              background: 'var(--osd-bg)',
              border: `2px solid ${col}`,
              fontFamily: NUM,
              fontSize: 34,
              boxShadow: glow(col, 30, '59'),
            }}
          >
            {a.n}
          </div>
          <h3
            style={{
              fontFamily: 'var(--osd-font-display)',
              fontWeight: 400,
              fontSize: titleSize,
              lineHeight: 1.05,
              margin: '28px 0 0',
            }}
          >
            {a.title}
          </h3>
          <p style={{ margin: '14px 0 0', fontSize: 23, lineHeight: 1.45, color: c.soft }}>{a.desc}</p>
          {a.tag && (
            <div
              style={{
                marginTop: 16,
                display: 'inline-flex',
                gap: 10,
                alignItems: 'center',
                fontFamily: mono,
                fontSize: 15,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: col,
              }}
            >
              <i style={{ width: 8, height: 8, borderRadius: '50%', background: col, boxShadow: `0 0 10px ${col}` }} />
              {a.tag}
            </div>
          )}
        </div>
      );
    })}
  </div>
);

// Timeline with pins on an axis (steps of an algorithm).
type Pin = { label: string; title: ReactNode; desc: ReactNode; hot?: boolean };
const Pins = ({ items, top }: { items: Pin[]; top: number }) => (
  <div style={{ position: 'absolute', left: PAD, right: PAD, top }}>
    <div
      className="gx"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 58,
        height: 1,
        background: 'linear-gradient(90deg, rgba(238,235,228,0.3), rgba(238,235,228,0.22) 90%, transparent)',
        ...delay(0.3),
      }}
    />
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((it, i) => {
        const col = it.hot ? c.red : c.blue;
        return (
          <div key={it.label} className="rv" style={{ position: 'relative', paddingRight: 34, ...delay(0.45 + 0.14 * i) }}>
            <div
              style={{
                fontFamily: mono,
                fontSize: 18,
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: it.hot ? c.red : c.muted,
                height: 40,
              }}
            >
              {it.label}
            </div>
            <span
              style={{
                position: 'absolute',
                left: 0,
                top: 50,
                width: 17,
                height: 17,
                borderRadius: '50%',
                background: 'var(--osd-bg)',
                border: `2px solid ${col}`,
                boxShadow: `0 0 18px ${col}${it.hot ? 'cc' : '66'}`,
              }}
            />
            <div style={{ marginTop: 50 }}>
              <h4 style={{ margin: 0, fontFamily: 'var(--osd-font-display)', fontWeight: 400, fontSize: 34, lineHeight: 1.05 }}>
                {it.title}
              </h4>
              <p style={{ margin: '12px 0 0', fontSize: 22, lineHeight: 1.45, color: c.soft }}>{it.desc}</p>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

// Side-by-side boxes; `hot` gets the glowing border.
type Box3 = { label: string; title: ReactNode; desc: ReactNode; hot?: boolean };
const Pipe = ({ items, start = 0.9 }: { items: Box3[]; start?: number }) => (
  <div style={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, 1fr)`, gap: 26 }}>
    {items.map((it, i) => (
      <div
        key={it.label}
        className="rv"
        style={{
          padding: '24px 28px 26px',
          border: `1px solid ${it.hot ? 'rgba(126,166,255,0.75)' : 'rgba(238,235,228,0.18)'}`,
          borderRadius: 8,
          background: 'rgba(9,12,20,0.72)',
          boxShadow: it.hot ? '0 0 40px -10px rgba(126,166,255,0.6)' : undefined,
          ...delay(start + 0.14 * i),
        }}
      >
        <div
          style={{
            fontFamily: mono,
            fontSize: 15,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: it.hot ? c.blue : c.muted,
          }}
        >
          {it.label}
        </div>
        <h4 style={{ margin: '10px 0 0', fontFamily: 'var(--osd-font-display)', fontWeight: 400, fontSize: 38, lineHeight: 1.05 }}>
          {it.title}
        </h4>
        <p style={{ margin: '10px 0 0', fontSize: 23, lineHeight: 1.45, color: c.soft }}>{it.desc}</p>
      </div>
    ))}
  </div>
);

// Terminal window whose lines appear one by one.
const Console = ({
  title,
  lines,
  accent = c.blue,
  start = 0.8,
  step = 0.22,
  size = 21,
}: {
  title: string;
  lines: ReactNode[];
  accent?: string;
  start?: number;
  step?: number;
  size?: number;
}) => (
  <div
    className="rv"
    style={{
      background: 'rgba(4,6,10,0.9)',
      border: `1px solid ${accent}59`,
      borderRadius: 10,
      fontFamily: mono,
      fontSize: size,
      lineHeight: 1.55,
      boxShadow: `0 40px 120px -50px ${accent}99`,
      overflow: 'hidden',
      ...delay(0.45),
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '14px 20px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        fontSize: 14,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        color: c.muted,
      }}
    >
      <i style={{ width: 10, height: 10, borderRadius: '50%', background: accent }} />
      <i style={{ width: 10, height: 10, borderRadius: '50%', background: c.dim }} />
      <i style={{ width: 10, height: 10, borderRadius: '50%', background: c.dim, marginRight: 12 }} />
      {title}
    </div>
    <div style={{ padding: '16px 0 20px' }}>
      {lines.map((ln, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static listing
        <div key={i} className="tin" style={{ padding: '0 26px', whiteSpace: 'pre', minHeight: '1.55em', ...delay(start + step * i) }}>
          {ln}
        </div>
      ))}
      <span
        className="cur"
        style={{ display: 'inline-block', width: 11, height: 22, margin: '6px 0 0 26px', background: accent, verticalAlign: -4 }}
      />
    </div>
  </div>
);

// Minimal Python highlighting for the code console.
const PY = /(#.*$)|("[^"]*")|\b(def|if|elif|else|return|for|in)\b|\b(\d+(?:\.\d+)?)\b/g;
const py = (line: string): ReactNode => {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(PY)) {
    const at = m.index ?? 0;
    if (at > last) out.push(line.slice(last, at));
    const color = m[1] ? c.muted : m[2] ? c.green : m[3] ? '#c58cff' : '#e9b44c';
    out.push(
      <span key={at} style={{ color }}>
        {m[0]}
      </span>,
    );
    last = at + m[0].length;
  }
  out.push(line.slice(last));
  return <span style={{ color: '#d6d9e0' }}>{out}</span>;
};

// ───────────────────────── charts ─────────────────────────

const Spectrum = ({ vals, k, w = 760, h = 380, start = 0.7 }: { vals: number[]; k: number; w?: number; h?: number; start?: number }) => {
  const max = Math.max(...vals) * 1.08;
  const bw = w / vals.length;
  return (
    <svg width={w} height={h + 40} style={{ display: 'block', overflow: 'visible' }}>
      <line x1={0} x2={w} y1={h} y2={h} stroke={c.dim} />
      {vals.map((v, i) => {
        const bh = Math.max(3, (v / max) * h);
        return (
          <g key={`b${i}`}>
            <rect
              className="gy"
              x={i * bw + bw * 0.18}
              y={h - bh}
              width={bw * 0.64}
              height={bh}
              rx={3}
              fill={i < k ? c.blue : 'rgba(205,212,228,0.35)'}
              style={{
                ...delay(start + 0.07 * i),
                filter: i < k ? `drop-shadow(0 0 8px ${c.blue}aa)` : undefined,
              }}
            />
            <text x={i * bw + bw / 2} y={h + 32} fill={c.muted} fontSize={19} fontFamily={mono} textAnchor="middle">
              λ{i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

type Series = { curve: Curve; color: string; label: string };
const LineChart = ({
  series,
  logx,
  ticks,
  w,
  h,
  xlabel,
  band,
  start = 0.8,
}: {
  series: Series[];
  logx?: boolean;
  ticks: number[];
  w: number;
  h: number;
  xlabel: string;
  band?: [number, number];
  start?: number;
}) => {
  const fx = (v: number) => (logx ? Math.log10(v) : v);
  const xs = series[0].curve.x.map(fx);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const X = (v: number) => ((fx(v) - x0) / (x1 - x0)) * w;
  const Y = (v: number) => h - ((v + 0.05) / 1.1) * h;
  return (
    <svg width={w} height={h + 80} style={{ display: 'block', overflow: 'visible' }}>
      {band && (
        <rect
          className="fi"
          x={X(band[0])}
          y={0}
          width={X(band[1]) - X(band[0])}
          height={h}
          fill="rgba(126,166,255,0.10)"
          style={delay(start + 1.6)}
        />
      )}
      {[0, 0.5, 1].map((t) => (
        <g key={`y${t}`}>
          <line x1={0} x2={w} y1={Y(t)} y2={Y(t)} stroke={c.rule} />
          <text x={-16} y={Y(t) + 6} fill={c.muted} fontSize={19} fontFamily={mono} textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      {ticks.map((t) => (
        <text key={`x${t}`} x={X(t)} y={h + 34} fill={c.muted} fontSize={19} fontFamily={mono} textAnchor="middle">
          {t}
        </text>
      ))}
      <text x={w / 2} y={h + 72} fill={c.soft} fontSize={22} fontFamily={mono} textAnchor="middle">
        {xlabel}
      </text>
      {series.map((sr, k) => {
        const pts = sr.curve.x
          .map((x, i) => [x, sr.curve.y[i]] as const)
          .filter((p): p is readonly [number, number] => p[1] !== null);
        return (
          <g key={sr.label} style={{ filter: `drop-shadow(0 0 6px ${sr.color}99)` }}>
            <polyline
              className="draw"
              pathLength={1}
              points={pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}
              fill="none"
              stroke={sr.color}
              strokeWidth={3}
              strokeLinejoin="round"
              style={delay(start + 0.3 * k)}
            />
            {pts.map(([x, y], i) => (
              <circle
                key={`${sr.label}${x}`}
                className="fi"
                cx={X(x)}
                cy={Y(y)}
                r={5}
                fill={sr.color}
                style={delay(start + 0.3 * k + (2.2 * i) / pts.length)}
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
};

const Legend = ({ color, children }: { color: string; children: ReactNode }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, marginRight: 36 }}>
    <span style={{ width: 26, height: 4, background: color, borderRadius: 2 }} />
    {children}
  </span>
);

// ───────────────────────── pages ─────────────────────────

const Cover: Page = () => (
  <Shell section="CS115 · Toán cho Khoa học máy tính" bg={BG.cloud}>
    <div className="stg" style={{ position: 'absolute', left: 0, right: 0, top: 580, textAlign: 'center' }}>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <Kicker>Đồ án cuối kỲ - CS115.R11</Kicker>
      </div>
      <h1
        style={{
          margin: '26px 0 0',
          fontFamily: 'var(--osd-font-display)',
          fontWeight: 400,
          fontSize: 'var(--osd-size-hero)',
          lineHeight: 1,
        }}
      >
        <Em>Spectral</Em> Clustering
      </h1>
      <div style={{ marginTop: 24, fontSize: 36, color: c.soft }}>Từ lý thuyết đồ thị và đại số tuyến tính đến bài toán phân cụm</div>
      <Note style={{ marginTop: 34 }}>GVHD: TS. Dương Việt Hằng · SV: Phan Minh Quân · 25521505</Note>
    </div>
    <div
      className="pop"
      style={{
        position: 'absolute',
        right: 120,
        top: 120,
        width: 300,
        textAlign: 'center',
        ...delay(1.2),
      }}
    >
      <div
        style={{
          width: 300,
          height: 300,
          padding: 10,
          boxSizing: 'border-box',
          background: '#ece9e4',
          borderRadius: 20,
          boxShadow: `0 30px 60px -30px rgba(0,0,0,0.9), 0 0 50px ${c.blue}40`,
        }}
      >
        <img src={slidesQr} alt="Mã QR mở bộ slide này" style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>
      <Note style={{ marginTop: 16 }}>Quét để xem slide</Note>
    </div>
  </Shell>
);

const Problem: Page = () => {
  const [ref, n] = useRevealed();
  return (
  <Shell section="Mở đầu · Bài toán" bg={n ? BG.blobs : BG.blobsRaw}>
    <Left>
      <div ref={ref}>
        <Clicks n={1} />
      </div>
      <Kicker>Bài toán phân cụm</Kicker>
      <Title>
        Chia dữ liệu thành các cụm phân biệt <span style={{ whiteSpace: 'nowrap' }}>
          <Em>khi không biết trước nhãn</Em>
        </span>
      </Title>
      <Body>
        Cho <i>x</i>₁, …, <i>x</i>ₙ ∈ ℝ<sup>d</sup>, chia thành <i>k</i> nhóm sao cho điểm cùng nhóm “giống” nhau
        hơn điểm khác nhóm.
      </Body>
      <Body>Ứng dụng: phân khúc khách hàng, phân đoạn ảnh, tìm cộng đồng trong mạng xã hội.</Body>
      <Note style={{ marginTop: 48 }}>Bên phải: make_blobs · n = 500 · 3 cụm · seed 42</Note>
    </Left>
  </Shell>
  );
};

const KMeansFails: Page = () => (
  <Shell section="Mở đầu · Giới hạn của K-means" bg={BG.moonsKmAri}>
    <div
      className="pop"
      style={{
        position: 'absolute',
        left: KM_CARD.x,
        top: KM_CARD.y,
        width: KM_CARD.w,
        height: KM_CARD.h,
        padding: 20,
        boxSizing: 'border-box',
        background: 'rgba(14,16,22,0.82)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 'var(--osd-radius)',
        boxShadow: '0 40px 80px -40px rgba(0,0,0,0.9)',
        ...delay(0.9),
      }}
    >
      <img src={kmeansImg} alt="K-means trên make_moons, ARI = 0.45" style={{ width: '100%', display: 'block' }} />
    </div>
    <Note className="fi" style={{ position: 'absolute', left: KM_CARD.x, top: KM_CARD.y + KM_CARD.h + 24, ...delay(1.2) }}>
      matplotlib · sklearn KMeans · cùng 500 điểm make_moons
    </Note>
    <div
      style={{
        position: 'absolute',
        left: -80,
        top: 110,
        width: 1180,
        height: 760,
        background: 'radial-gradient(closest-side, rgba(7,8,12,0.9), rgba(7,8,12,0.72) 55%, rgba(7,8,12,0))',
        pointerEvents: 'none',
      }}
    />
    <Left>
      <Kicker color={c.red}>K-means trên Moons</Kicker>
      <Big color={c.red}>
        ARI <Count to={S.ari.km} digits={2} />
      </Big>
      <Body>
        K-means gán mỗi điểm cho <Em color={c.red}>tâm gần nhất</Em>, nên biên giữa hai cụm luôn là một đường
        thẳng.
      </Body>
      <Body>Nó giả định cụm là khối cầu, lồi. Hai nửa trăng không lồi, nên bị cắt ngang.</Body>
    </Left>
  </Shell>
);

const Idea: Page = () => (
  <Shell section="Mở đầu · Ý tưởng" bg={BG.moonsEdges}>
    <Left>
      <Kicker>Ý tưởng</Kicker>
      <Title>
        Dữ liệu thành <Em>đồ thị</Em>
      </Title>
      <Body>
        Chỉ dùng thông tin <Em>cục bộ</Em>: hai điểm gần nhau thì nối bằng cạnh có trọng số lớn.
      </Body>
      <Body>
        Phân cụm trở thành <Em>cắt đồ thị</Em>: bỏ ít cạnh nhất để tách đồ thị thành các phần.
      </Body>
      <Note style={{ marginTop: 48 }}>Đồ thị k-NN · 10 láng giềng · {S.edges.length} cạnh</Note>
    </Left>
  </Shell>
);

const Questions: Page = () => (
  <Shell section="Mở đầu · Câu hỏi nghiên cứu">
    <Left width={1500} top={190}>
      <Kicker>Ba câu hỏi</Kicker>
      <Title>
        Báo cáo trả lời <Em>ba câu hỏi</Em>
      </Title>
      <div style={{ marginTop: 56 }}>
        <Steps>
          <Step>
            <Item n="01">Vì sao vector riêng của ma trận Laplace mang thông tin về cụm?</Item>
          </Step>
          <Step>
            <Item n="02">
              Ba biến thể L, <Lrw />, <Lsym /> khác nhau thế nào, trên lý thuyết và thực nghiệm?
            </Item>
          </Step>
          <Step>
            <Item n="03">Kết quả nhạy đến đâu với cách dựng đồ thị, tham số σ và số cụm k?</Item>
          </Step>
        </Steps>
      </div>
    </Left>
  </Shell>
);

const Roadmap6: Page = () => (
  <Shell section="Mở đầu · Lộ trình" bg={BG.floor}>
    <Left width={1680} top={190}>
      <Kicker>Lộ trình</Kicker>
      <Title>
        Từ dữ liệu đến <Em>nhãn cụm</Em>
      </Title>
    </Left>
    <Timeline
      top={400}
      acts={[
        { n: 'I', title: 'Dữ liệu', desc: 'n điểm trong ℝᵈ, không có nhãn' },
        { n: 'II', title: 'Đồ thị', desc: 'k-NN hoặc Gaussian, ma trận W' },
        {
          n: 'III',
          title: 'Bài toán cắt',
          desc: 'RatioCut, Ncut',
          color: c.red,
          tag: 'NP-hard',
        },
        { n: 'IV', title: 'Nới lỏng', desc: 'Bỏ ràng buộc rời rạc' },
        { n: 'V', title: 'Trị riêng', desc: 'k vector riêng nhỏ nhất của L' },
        { n: 'VI', title: 'K-means', desc: 'Làm tròn về nhãn' },
      ]}
    />
  </Shell>
);

const FOUNDATIONS = [
    { n: '01', area: 'Lý thuyết đồ thị', tool: 'Đồ thị có trọng số, bậc của đỉnh, thành phần liên thông, lát cắt cut(A, Ā).', used: 'Dựng đồ thị · MinCut, RatioCut, Ncut' },
    { n: '02', area: 'Đại số tuyến tính', tool: 'Định lý phổ L = UΛUᵀ, dạng toàn phương fᵀLf, ma trận đồng dạng.', used: 'Ma trận Laplace · hai bản chuẩn hóa' },
    { n: '03', area: 'Tối ưu', tool: 'Bài toán cắt cân bằng là NP-hard; nới lỏng thành min tr(HᵀLH), giải bằng Rayleigh–Ritz / Ky Fan.', used: 'Nới lỏng RatioCut và Ncut' },
    { n: '04', area: 'Xác suất & nhiễu', tool: 'Bước ngẫu nhiên P = D⁻¹W là xích Markov; Davis–Kahan: nhiễu nhỏ thì không gian riêng ít lệch.', used: 'Góc nhìn Ncut · dữ liệu thật' },
];

const Foundations: Page = () => (
  <Shell section="Mở đầu · Nền tảng toán học">
    <Left width={1680} top={190}>
      <Kicker>Nền tảng toán học</Kicker>
      <Title>
        Bốn mảng toán <Em>đỡ cả phương pháp</Em>
      </Title>
    </Left>
    <div
      style={{
        position: 'absolute',
        left: PAD,
        right: PAD,
        top: 420,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '34px 64px',
      }}
    >
      {FOUNDATIONS.map((f, i) => (
        <div
          key={f.n}
          className="rv"
          style={{ borderTop: `1px solid ${c.rule}`, paddingTop: 24, ...delay(0.5 + 0.12 * i) }}
        >
          <div style={{ display: 'flex', gap: 24, alignItems: 'baseline' }}>
            <span style={{ fontFamily: mono, fontSize: 22, color: 'var(--osd-accent)', textShadow: glow(c.blue, 12, '99') }}>
              {f.n}
            </span>
            <span style={{ fontFamily: 'var(--osd-font-display)', fontSize: 44 }}>{f.area}</span>
          </div>
          <div style={{ marginTop: 12, fontSize: 28, lineHeight: 1.45, color: c.soft }}>{f.tool}</div>
          <div style={{ marginTop: 10, fontFamily: mono, fontSize: 19, color: c.muted }}>
            dùng ở: {f.used}
          </div>
        </div>
      ))}
    </div>
  </Shell>
);

const Graphs: Page = () => (
  <Shell section="I · Đồ thị tương đồng" bg={BG.floor}>
    <Left width={1680} top={190}>
      <Kicker>Dựng đồ thị</Kicker>
      <Title>
        Ba cách nối các điểm <Em>gần nhau</Em>
      </Title>
    </Left>
    <Roadmap
      top={400}
      acts={[
        {
          n: 'ε',
          title: 'ε-neighborhood',
          desc: (
            <>
              Nối <i>i</i>, <i>j</i> nếu ‖<i>x</i>ᵢ − <i>x</i>ⱼ‖ &lt; ε. Đơn giản, nhưng một ε khó hợp với mọi mật độ.
            </>
          ),
          color: c.muted,
        },
        {
          n: 'k',
          title: 'k-NN',
          desc: 'Nối nếu một điểm thuộc k láng giềng gần nhất của điểm kia. Tự thích nghi mật độ.',
          color: c.green,
          tag: 'mặc định · 10 láng giềng',
        },
        {
          n: 'σ',
          title: 'Gaussian đầy đủ',
          desc: 'Mọi cặp đều nối, trọng số giảm theo khoảng cách. Phụ thuộc mạnh vào σ.',
          color: c.red,
        },
      ]}
    />
    <M k="W" size={44} className="rv" style={{ position: 'absolute', left: 1240, top: 800, ...delay(1.1) }} />
  </Shell>
);

const Laplacian: Page = () => (
  <Shell section="II · Ma trận Laplace">
    <Left width={1500} top={190}>
      <Kicker>Định nghĩa</Kicker>
      <Title>
        Một ma trận đo <Em>độ trơn</Em> trên đồ thị
      </Title>
      <div style={{ display: 'flex', gap: 120, alignItems: 'center', marginTop: 60 }}>
        <M k="L" size={64} />
        <M k="quad" size={56} />
      </div>
      <Body style={{ marginTop: 56, maxWidth: 1400 }}>
        <i>D</i> = diag(<i>d</i>₁, …, <i>d</i>ₙ) là ma trận bậc. Vế phải nhỏ khi <i>f</i> gần như hằng trên các
        đỉnh nối nhau bằng cạnh nặng: <Em>vector trơn trên đồ thị ⇔ fᵀLf nhỏ</Em>.
      </Body>
      <Body style={{ maxWidth: 1400 }}>
        <Em>Định lý phổ</Em>: <i>L</i> đối xứng thực nên <i>L</i> = <i>U</i>Λ<i>U</i>ᵀ với <i>U</i> trực chuẩn, mọi
        trị riêng đều thực. Thêm nửa xác định dương: 0 = λ₁ ≤ λ₂ ≤ … ≤ λₙ, và λ₁ = 0 ứng với vector 𝟙.
      </Body>
    </Left>
  </Shell>
);

const Components: Page = () => (
  <Shell section="II · Mệnh đề 3.2">
    <Left width={820}>
      <Kicker>Trường hợp lý tưởng</Kicker>
      <Title size={72}>
        Số trị riêng 0 = <Em>số thành phần liên thông</Em>
      </Title>
      <M k="zero" size={46} style={{ marginTop: 44 }} />
      <Body>
        Không gian riêng của 0 sinh bởi các vector chỉ thị 𝟙<sub>A₁</sub>, …, 𝟙<sub>Aₖ</sub>. Điểm cùng cụm có{' '}
        <Em>cùng một hàng</Em> trong ma trận vector riêng.
      </Body>
      <Body>Dữ liệu có nhiễu: chỉ còn nhiễu nhỏ (Davis–Kahan), cấu trúc cụm vẫn giữ.</Body>
    </Left>
    <div className="fi" style={{ position: 'absolute', left: 1040, top: 300, ...delay(0.5) }}>
      <Spectrum vals={S.spectrum.Blobs} k={3} start={0.8} />
      <Note style={{ marginTop: 40, width: 760 }}>
        Phổ <Lsym /> của Blobs (k-NN): 3 trị riêng xấp xỉ 0
      </Note>
    </div>
  </Shell>
);

const Normalized: Page = () => (
  <Shell section="II · Hai ma trận chuẩn hóa">
    <Left width={1600} top={190}>
      <Kicker>Chuẩn hóa theo bậc</Kicker>
      <Title>
        Hai biến thể, <Em>cùng một phổ</Em>
      </Title>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 26, marginTop: 56 }}>
        <M k="lsym" size={52} />
        <M k="lrw" size={52} />
        <M k="gen" size={52} />
      </div>
      <Body style={{ maxWidth: 1450 }}>
        <i>L</i>
        <sub>rw</sub> = <i>D</i>
        <sup>−1/2</sup>
        <i>L</i>
        <sub>sym</sub>
        <i>D</i>
        <sup>1/2</sup> nên hai ma trận <Em>đồng dạng</Em>: cùng trị riêng, vector riêng lệch nhau đúng một thừa số{' '}
        <i>D</i>
        <sup>1/2</sup>. Thừa số này là lý do NJW phải chuẩn hóa hàng.
      </Body>
    </Left>
  </Shell>
);

const MinCut: Page = () => (
  <Shell section="III · Cắt đồ thị">
    <Left width={700}>
      <Kicker color={c.red}>MinCut</Kicker>
      <Title>
        {'Lát cắt cực tiểu thường chỉ '}
        <Em color={c.red}>tách một điểm</Em>
      </Title>
      <Body>
        Thuật toán tìm lát cắt cực tiểu toàn cục (Stoer-Wagner) tách ra đúng một điểm ngoại lai: |<i>A</i>| = 1, ARI = 0.
      </Body>
      <Body>
        Cần <Em>phạt</Em> những phần quá nhỏ.
      </Body>
    </Left>
    <div
      className="rv"
      style={{
        position: 'absolute',
        left: 880,
        top: 250,
        width: 920,
        padding: 24,
        background: 'rgba(14,16,22,0.82)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 'var(--osd-radius)',
        boxShadow: '0 40px 80px -40px rgba(0,0,0,0.9)',
        ...delay(0.7),
      }}
    >
      <img src={mincutImg} alt="MinCut và Spectral Clustering trên make_moons" style={{ width: '100%', display: 'block' }} />
    </div>
    <Note className="rv" style={{ position: 'absolute', left: 880, top: 720, width: 920, ...delay(0.9) }}>
      make_moons · n = 300 · nhiễu 0.12 · Gaussian σ = 0.2
    </Note>
  </Shell>
);

const Cuts: Page = () => (
  <Shell section="III · RatioCut và Ncut">
    <Left width={1600} top={190}>
      <Kicker>Phạt mất cân bằng</Kicker>
      <Title>
        {'Chia lát cắt cho '}<Em>kích thước</Em> của mỗi phần
      </Title>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, marginTop: 40 }}>
        <M k="ratiocut" size={52} />
        <M k="ncut" size={52} />
      </div>
      <Body style={{ maxWidth: 1450 }}>
        RatioCut đo kích thước bằng <Em>số điểm</Em> |<i>A</i>|, Ncut bằng <Em>tổng bậc</Em> vol(<i>A</i>). Phần càng
        nhỏ, mẫu số càng nhỏ, hàm mục tiêu càng lớn.
      </Body>
      <Body style={{ maxWidth: 1450 }}>
        Cái giá: cả hai bài toán đều <Em color={c.red}>NP-hard</Em>.
      </Body>
    </Left>
  </Shell>
);

const Relax: Page = () => (
  <Shell section="III · Nới lỏng">
    <Left width={1600} top={190}>
      <Kicker>Từ tổ hợp sang đại số</Kicker>
      <Title>
        Từ NP-hard đến <Em>bài toán trị riêng</Em>
      </Title>
      <Steps>
        <div style={{ marginTop: 48, ...delay(0.9) }}>
          <M k="trace" size={50} />
          <Note style={{ marginTop: 10 }}>H là ma trận chỉ thị: h_ij = 1/√|A_j| nếu x_i ∈ A_j, 0 nếu không</Note>
        </div>
        <Step>
          <div style={{ marginTop: 40 }}>
            <M k="relax" size={50} />
            <Note style={{ marginTop: 10 }}>Bỏ ràng buộc rời rạc, chỉ giữ HᵀH = I</Note>
          </div>
        </Step>
        <Step>
          <Body style={{ maxWidth: 1450 }}>
            Rayleigh–Ritz / Ky Fan: nghiệm là <Em>k vector riêng ứng với k trị riêng nhỏ nhất</Em> của <i>L</i>.
            Nghiệm này liên tục, nên cần K-means để làm tròn về nhãn.
          </Body>
        </Step>
      </Steps>
    </Left>
  </Shell>
);

const NcutView: Page = () => (
  <Shell section="III · Nới lỏng Ncut">
    <Left width={1600} top={190}>
      <Kicker>Ncut</Kicker>
      <Title>
        Ncut dẫn tới{' '}
        <Em>
          <Lrw />
        </Em>{' '}
        và{' '}
        <Em>
          <Lsym />
        </Em>
      </Title>
      <M k="hd" size={50} style={{ marginTop: 52 }} />
      <Body style={{ maxWidth: 1450 }}>
        Ràng buộc mang thêm <i>D</i>. Nghiệm là vector riêng của <i>L</i>
        <sub>rw</sub> (Shi–Malik); đặt <i>U</i> = <i>D</i>
        <sup>1/2</sup>
        <i>H</i> thì thành vector riêng của <i>L</i>
        <sub>sym</sub> (NJW).
      </Body>
      <div style={{ marginTop: 48, paddingTop: 32, borderTop: `1px solid ${c.rule}` }}>
        <Note>Góc nhìn bước ngẫu nhiên, P = D⁻¹W</Note>
        <M k="walk" size={46} style={{ marginTop: 14 }} />
        <Body style={{ marginTop: 18, maxWidth: 1450 }}>
          Ncut nhỏ ⇔ người đi ngẫu nhiên <Em>hiếm khi nhảy</Em> sang cụm khác.
        </Body>
      </div>
    </Left>
  </Shell>
);

const Algorithm: Page = () => (
  <Shell section="IV · Thuật toán" bg={BG.floor}>
    <Left width={1680} top={190}>
      <Kicker>Ng–Jordan–Weiss</Kicker>
      <Title size={72}>
        Năm bước của <Em>NJW</Em>
      </Title>
    </Left>
    <Pins
      top={340}
      items={[
        { label: 'Bước 1', title: 'Ma trận W', desc: 'k-NN hoặc Gaussian' },
        {
          label: 'Bước 2',
          title: 'Laplace',
          desc: (
            <>
              <Lsym /> = I − D⁻¹ᐟ²WD⁻¹ᐟ²
            </>
          ),
          hot: true,
        },
        { label: 'Bước 3', title: 'k vector riêng', desc: 'U ∈ ℝⁿˣᵏ, ứng với k trị riêng nhỏ nhất', hot: true },
        { label: 'Bước 4', title: 'Chuẩn hóa hàng', desc: 'Mỗi hàng của U về độ dài 1, được T', hot: true },
        { label: 'Bước 5', title: 'K-means', desc: 'Phân cụm các hàng của T' },
      ]}
    />
    <div style={{ position: 'absolute', left: PAD, right: PAD, top: 660 }}>
      <Note className="rv" style={{ marginBottom: 20, ...delay(1.2) }}>
        Ba biến thể chỉ khác ở bước 2–4 (màu đỏ)
      </Note>
      <Pipe
        start={1.3}
        items={[
          { label: 'Biến thể 1', title: 'Không chuẩn hóa', desc: 'Vector riêng của L · nới lỏng RatioCut' },
          {
            label: 'Biến thể 2',
            title: 'Shi–Malik',
            desc: (
              <>
                Lu = λDu (tức <Lrw />) · Ncut · không cần bước 4
              </>
            ),
          },
          {
            label: 'Biến thể 3',
            title: 'NJW',
            desc: (
              <>
                <Lsym /> + chuẩn hóa hàng · Ncut
              </>
            ),
            hot: true,
          },
        ]}
      />
    </div>
  </Shell>
);

const RowsU: Page = () => (
  <Shell section="IV · Vì sao chuẩn hóa hàng" bg={BG.U}>
    <Left>
      <Kicker>Hàng của U · ma trận L-sym</Kicker>
      <Title>
        Mỗi cụm nằm trên <Em>một tia</Em>
      </Title>
      <M k="row" size={52} style={{ marginTop: 44 }} />
      <Body>
        Hướng <i>r</i>ⱼ trực chuẩn, nhưng độ dài ∝ √<i>d</i>ᵢ. Điểm bậc nhỏ (rìa cụm, ngoại lai) nằm{' '}
        <Em>sát gốc</Em>, nơi các tia gần nhau: K-means dễ gán nhầm.
      </Body>
      <Note style={{ marginTop: 40 }}>Moons · Gaussian σ = 0.2 · màu theo nhãn thật</Note>
    </Left>
  </Shell>
);

const RowsT: Page = () => (
  <Shell section="IV · Vì sao chuẩn hóa hàng" bg={BG.T}>
    <Left>
      <Kicker>Hàng của T (sau chuẩn hóa)</Kicker>
      <Title>
        Mỗi tia co về <Em>một điểm</Em>
      </Title>
      <M k="t" size={52} style={{ marginTop: 44 }} />
      <Body>
        Chuẩn hóa xóa đúng thừa số √(<i>d</i>ᵢ/vol(<i>A</i>ⱼ)). Mọi điểm của cụm <i>A</i>ⱼ về cùng <i>r</i>ⱼ trên
        đường tròn đơn vị; các <i>r</i>ⱼ cách nhau <Em>√2</Em>.
      </Body>
      <Body>Lúc này K-means gần như không thể sai.</Body>
    </Left>
  </Shell>
);

const RowsH: Page = () => (
  <Shell section="IV · Shi–Malik" bg={BG.H}>
    <Left>
      <Kicker color={c.green}>Hàng của H · ma trận L-rw</Kicker>
      <Title>
        Shi–Malik <Em color={c.green}>không cần</Em> chuẩn hóa
      </Title>
      <Body>
        Không gian riêng lý tưởng của <i>L</i>
        <sub>rw</sub> sinh bởi chính các vector chỉ thị 𝟙<sub>Aⱼ</sub>, nên các hàng trong một cụm vốn đã gần như
        trùng nhau.
      </Body>
      <Body>
        Ta giải <i>Lu</i> = λ<i>Du</i> bằng scipy.linalg.eigh(L, D): đối xứng, ổn định số, cho luôn{' '}
        <i>H</i>ᵀ<i>DH</i> = <i>I</i>.
      </Body>
    </Left>
  </Shell>
);

const Solved: Page = () => (
  <Shell section="IV · Kết quả trên Moons" bg={BG.moonsNjw}>
    <Left>
      <Kicker>NJW trên Moons</Kicker>
      <Big color={c.blue}>
        ARI <Count to={S.ari.njw} digits={2} />
      </Big>
      <Body>
        Cùng dữ liệu, cùng <i>k</i> = 2. Hai nửa trăng được <Em>tách đúng hoàn toàn</Em>.
      </Body>
      <Body>K-means trên cùng dữ liệu: ARI {S.ari.km.toFixed(2)}.</Body>
      <Note style={{ marginTop: 40 }}>k-NN 10 láng giềng · seed 42</Note>
    </Left>
  </Shell>
);

// ── V · Thực nghiệm: dữ liệu, phương pháp, đánh giá ──

const Data: Page = () => {
  const [ref, n] = useRevealed();
  return (
    <Shell section="V · Thực nghiệm · Dữ liệu" bg={DS_BG[n]}>
      <Left width={780} top={190}>
        <Kicker>Dữ liệu</Kicker>
        <Title size={72}>
          8 bộ dữ liệu, <Em>8 hình dạng</Em>
        </Title>
        <div ref={ref} style={{ marginTop: 40, fontFamily: mono, fontSize: 24 }}>
          {DATASETS.map((d, i) => {
            const on = i === n;
            const ds = S.ds[d];
            return (
              <div
                key={d}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '210px 1fr 1fr 1fr',
                  alignItems: 'center',
                  padding: '9px 0 9px 22px',
                  borderLeft: `2px solid ${on ? c.blue : 'transparent'}`,
                  boxShadow: on ? `-12px 0 24px -14px ${c.blue}` : undefined,
                  color: on ? 'var(--osd-text)' : c.dim,
                  transition: `color 0.6s ${EASE}, border-color 0.6s ${EASE}`,
                }}
              >
                <span style={{ fontFamily: 'var(--osd-font-body)', fontSize: 28 }}>{d}</span>
                <span>n = {ds.n}</span>
                <span>d = {ds.d}</span>
                <span>k = {ds.k}</span>
              </div>
            );
          })}
          <Clicks n={DATASETS.length - 1} />
        </div>
        <Note style={{ marginTop: 30 }}>5 bộ giả lập (n = 500) · 3 bộ thật, vẽ bằng PCA 2 chiều · màu theo nhãn thật</Note>
      </Left>
    </Shell>
  );
};

const CODE = [
  'def spectral_clustering(X, k, variant="njw"):',
  '    W = knn_affinity(X, n_neighbors=10)      # 1. đồ thị k-NN',
  '    d = W.sum(axis=1)',
  '    L = np.diag(d) - W                        # 2. Laplace',
  '    if variant == "njw":',
  '        vals, U = eigh(L / np.sqrt(np.outer(d, d)))   # L_sym',
  '    elif variant == "shi_malik":',
  '        vals, U = eigh(L, np.diag(d))         # Lu = λDu',
  '    else:',
  '        vals, U = eigh(L)',
  '    U = U[:, :k]                              # 3. k vector riêng',
  '    if variant == "njw":',
  '        U /= np.linalg.norm(U, axis=1, keepdims=True)  # 4.',
  '    return KMeans(k, n_init=10).fit_predict(U)  # 5. K-means',
];

const Method: Page = () => (
  <Shell section="V · Thực nghiệm · Phương pháp">
    <Left width={600} top={190}>
      <Kicker color={c.green}>Phương pháp</Kicker>
      <Title size={72}>
        Cài đặt 3 biến thể<br /><Em color={c.green}>Spectral Clustering</Em>
      </Title>
      <Body style={{ fontSize: 30 }}>
        Ba biến thể cài bằng NumPy/SciPy, chung một hàm. K-means cài đặt qua scikit-learn làm mốc so sánh.
      </Body>
      <Body style={{ fontSize: 30 }}>
        Mặc định: đồ thị k-NN 10 láng giềng, <i>k</i> bằng số cụm thật.
      </Body>
      <Note style={{ marginTop: 36 }}>code/src/spectral.py (rút gọn)</Note>
    </Left>
    <div style={{ position: 'absolute', left: 790, top: 200, width: 1010 }}>
      <Console title="spectral.py" accent={c.green} size={19} start={0.9} step={0.16} lines={CODE.map(py)} />
    </div>
  </Shell>
);

const Eval: Page = () => {
  const [ref, n] = useRevealed();
  const ev = EVAL[n];
  const t = contingency(S.y, ev.lab);
  const score = ari(S.y, ev.lab);
  const color = n === 1 ? c.red : c.blue;
  const cell: CSSProperties = { padding: '10px 18px', textAlign: 'right' };
  return (
    <Shell section="V · Thực nghiệm · Đánh giá" bg={EVAL_BG[n]}>
      <Left width={820} top={190}>
        <Kicker color={c.red}>Đánh giá · ARI</Kicker>
        <Title size={72}>
          So nhãn dự đoán với <Em color={c.red}>nhãn thật</Em>
        </Title>
        <Body style={{ fontSize: 28, marginTop: 28 }}>
          ARI đếm mọi cặp điểm: cùng cụm hay khác cụm, có khớp với nhãn thật không. 1 là khớp hoàn toàn, quanh 0 là như
          gán ngẫu nhiên. Tên nhãn không quan trọng.
        </Body>
        <div ref={ref} style={{ marginTop: 34, display: 'flex', gap: 56, alignItems: 'flex-end' }}>
          <div>
            <Note>{ev.name}</Note>
            <div style={{ fontFamily: NUM, fontSize: 120, lineHeight: 1, color, textShadow: glow(color, 40, '77') }}>
              ARI <Count key={n} to={score} digits={2} wait={n ? 0.2 : 0.8} dur={1.2} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto auto auto', fontFamily: mono, fontSize: 22 }}>
            <span />
            {[0, 1].map((j) => (
              <span key={`h${j}`} style={{ ...cell, color: hex(PAL[j]) }}>
                cụm {j}
              </span>
            ))}
            {t.map((row, i) => (
              <Fragment key={`r${i}`}>
                <span style={{ ...cell, color: c.muted, textAlign: 'left' }}>
                  thật {i}
                </span>
                {row.map((v, j) => (
                  <span
                    key={`c${i}${j}`}
                    style={{ ...cell, background: `rgba(126,166,255,${(0.04 + (0.3 * v) / 250).toFixed(3)})`, borderRadius: 4 }}
                  >
                    <Count key={`${n}`} to={v} wait={n ? 0.2 : 0.8} dur={1.2} />
                  </span>
                ))}
              </Fragment>
            ))}
          </div>
          <Clicks n={EVAL.length - 1} />
        </div>
        <Note style={{ marginTop: 40 }}>Mỗi cấu hình chạy 10 seed (42–51) · báo cáo trung bình ± độ lệch chuẩn của ARI và NMI</Note>
      </Left>
    </Shell>
  );
};

const VERIFY_LINES: ReactNode[] = [
  <span key="a" style={{ color: c.muted }}>
    $ python -m pytest code/tests -v
  </span>,
  ...[
    'test_quadratic_form',
    'test_psd[unnormalized]',
    'test_psd[sym]',
    'test_components',
    'test_rw_and_sym_share_spectrum',
    'test_njw_rows_unit_norm',
    'test_eigengap_k',
  ].map((name) => (
    <span key={name}>
      {`::${name}`.padEnd(36)}
      <span style={{ color: c.green }}>PASSED</span>
    </span>
  )),
  <span key="b" style={{ color: c.green }}>
    ========== 7 passed ==========
  </span>,
  '',
  <span key="c" style={{ color: c.muted }}>
    # Shi–Malik của ta vs sklearn, cùng ma trận W, 10 seed
  </span>,
  ...DATASETS.map((d) => (
    <span key={d}>
      {d.padEnd(10)}
      {`${S.verify[d][0]}/${S.verify[d][1]}`.padEnd(8)}ARI = <span style={{ color: c.green }}>1.000</span>
    </span>
  )),
];

const Verify: Page = () => (
  <Shell section="V · Kiểm chứng cài đặt">
    <Left width={620} top={190}>
      <Kicker>Hai lớp kiểm chứng</Kicker>
      <Title size={72}>
        Cài đặt <Em>đúng với lý thuyết</Em>
      </Title>
      <Big color={c.green} size={120}>
        <Count to={7} />
        /7
      </Big>
      <Body style={{ fontSize: 28, marginTop: 14 }}>test theo đúng các mệnh đề trong báo cáo</Body>
      <Big color={c.blue} size={120}>
        <Count to={80} />
        /80
      </Big>
      <Body style={{ fontSize: 28, marginTop: 14 }}>lần chạy trùng nhãn scikit-learn (ARI = 1)</Body>
    </Left>
    <div style={{ position: 'absolute', left: 820, top: 200, width: 980 }}>
      <Console title="validator" accent={c.green} size={19} start={0.9} step={0.13} lines={VERIFY_LINES} />
    </div>
  </Shell>
);

const METHODS = ['K-means', 'unnormalized', 'shi_malik', 'njw'] as const;
const Table: Page = () => {
  const head: CSSProperties = { textAlign: 'center', color: c.muted, fontSize: 20, paddingBottom: 6 };
  return (
    <Shell section="V · So sánh phương pháp">
      <Left width={1000} top={190}>
        <Kicker>ARI trung bình · 10 seed</Kicker>
        <Title size={64}>
          Spectral thắng khi cụm <Em>không lồi</Em>
        </Title>
        <div
          style={{
            marginTop: 34,
            display: 'grid',
            gridTemplateColumns: '190px repeat(4, 1fr)',
            gap: 7,
            fontFamily: mono,
            fontSize: 24,
          }}
        >
          <span />
          <span style={head}>K-means</span>
          <span style={head}>Không CH</span>
          <span style={head}>Shi–Malik</span>
          <span style={head}>NJW</span>
          {DATASETS.map((d, row) => {
            const v = METHODS.map((m) => S.table[`${d}|${m}`]);
            const best = Math.max(...v);
            return (
              <Fragment key={d}>
                <span style={{ alignSelf: 'center', color: 'var(--osd-text)' }}>
                  {d}
                </span>
                {v.map((x, col) => (
                  <span
                    key={`${d}${METHODS[col]}`}
                    className="pop"
                    style={{
                      height: 50,
                      display: 'grid',
                      placeItems: 'center',
                      borderRadius: 6,
                      background: `rgba(126,166,255,${(0.04 + 0.5 * Math.max(0, x)).toFixed(3)})`,
                      border: x === best ? `1px solid ${c.blue}` : '1px solid transparent',
                      boxShadow: x === best ? glow(c.blue, 18, '88') : undefined,
                      color: x > 0.6 ? '#fff' : c.soft,
                      fontWeight: x === best ? 700 : 400,
                      ...delay(0.6 + 0.05 * (row + col)),
                    }}
                  >
                    <Count to={x} digits={2} wait={0.8 + 0.05 * (row + col)} dur={1.2} />
                  </span>
                ))}
              </Fragment>
            );
          })}
        </div>
      </Left>
      <div className="stg" style={{ position: 'absolute', left: 1240, top: 400, width: 560 }}>
        <Body style={{ margin: 0, fontSize: 30, ...delay(1.4) }}>Circles: K-means ≈ 0, NJW 0.93.</Body>
        <Body style={{ fontSize: 30, ...delay(1.6) }}>
          Cụm dạng khối (Blobs, Iris, Wine): K-means <Em>đủ tốt</Em> và nhanh hơn nhiều.
        </Body>
        <Body style={{ fontSize: 30, ...delay(1.8) }}>NJW tốt nhất hoặc hòa trên 6/8 bộ (ô viền sáng: tốt nhất hàng).</Body>
      </div>
    </Shell>
  );
};

const Sensitivity: Page = () => (
  <Shell section="V · Độ nhạy theo đồ thị">
    <Left width={1680} top={190}>
      <Kicker>Circles · NJW · trung bình 5 seed</Kicker>
      <Title>
        <Em>Đồ thị</Em> quan trọng hơn <Em>biến thể</Em>
      </Title>
    </Left>
    <div className="fi" style={{ position: 'absolute', left: 200, top: 440, ...delay(0.5) }}>
      <LineChart
        series={[{ curve: S.sens.rbf, color: c.blue, label: 'rbf' }]}
        logx
        ticks={[0.02, 0.05, 0.13, 0.32, 0.8, 2]}
        w={660}
        h={330}
        xlabel="σ (đồ thị Gaussian)"
        band={[0.05, 0.13]}
      />
    </div>
    <div className="fi" style={{ position: 'absolute', left: 1080, top: 440, ...delay(0.7) }}>
      <LineChart
        series={[{ curve: S.sens.knn, color: c.green, label: 'knn' }]}
        ticks={[3, 10, 20, 30, 50]}
        w={660}
        h={330}
        xlabel="số láng giềng (đồ thị k-NN)"
        start={1.1}
      />
    </div>
    <Note className="rv" style={{ position: 'absolute', left: PAD, right: PAD, top: 920, ...delay(2.4) }}>
      σ chỉ chạy trong khoảng hẹp [0.05, 0.13]; ra ngoài, ARI rơi từ 1 về 0. k-NN ổn định hơn, nhưng từ 30 láng giềng
      thì nối hai vòng tròn.
    </Note>
  </Shell>
);

const Varied: Page = () => (
  <Shell section="V · Khi bậc chênh lệch">
    <Left width={760} top={190}>
      <Kicker>Varied · đồ thị Gaussian</Kicker>
      <Title size={72}>
        Bậc chênh lệch, <Em>chuẩn hóa thắng</Em>
      </Title>
      <Body>
        Cụm dày có bậc lớn, cụm thưa bậc nhỏ. Chia theo vol(<i>A</i>) thay vì |<i>A</i>| giúp hai biến thể chuẩn
        hóa vượt xa.
      </Body>
      <Body>
        ARI lớn nhất: <span style={{ color: c.muted }}>0.57</span> · <span style={{ color: c.green }}>0.83</span> ·{' '}
        <span style={{ color: c.blue }}>0.90</span>
      </Body>
    </Left>
    <div className="fi" style={{ position: 'absolute', left: 1000, top: 300, ...delay(0.5) }}>
      <LineChart
        series={[
          { curve: S.sens.varied.unnormalized, color: c.muted, label: 'un' },
          { curve: S.sens.varied.shi_malik, color: c.green, label: 'sm' },
          { curve: S.sens.varied.njw, color: c.blue, label: 'njw' },
        ]}
        logx
        ticks={[0.03, 0.08, 0.2, 0.5, 1.26]}
        w={760}
        h={420}
        xlabel="σ"
      />
      <div style={{ marginTop: 20, fontSize: 24, color: c.soft }}>
        <Legend color={c.muted}>Không chuẩn hóa</Legend>
        <Legend color={c.green}>Shi–Malik</Legend>
        <Legend color={c.blue}>NJW</Legend>
      </div>
    </div>
  </Shell>
);

const Eigengap: Page = () => (
  <Shell section="V · Chọn số cụm">
    <Left width={820} top={190}>
      <Kicker>Eigengap heuristic</Kicker>
      <Title size={72}>
        Đúng <i>k</i> ổn định chỉ ở <Em color={c.red}>1/8</Em> bộ
      </Title>
      <M k="gap" size={44} style={{ marginTop: 36 }} />
      <div style={{ marginTop: 44 }}>
        <Spectrum vals={S.spectrum.Moons} k={2} w={720} h={250} start={1} />
      </div>
      <Note style={{ marginTop: 30 }}>
        Phổ <Lsym /> của Moons tăng đều: không có khoảng trống rõ sau λ₂
      </Note>
    </Left>
    <div style={{ position: 'absolute', left: 1100, top: 250, width: 700, fontFamily: mono, fontSize: 24 }}>
      <Note className="rv" style={{ marginBottom: 18, ...delay(0.6) }}>
        số seed (trên 10) chọn đúng k
      </Note>
      {DATASETS.map((d, i) => {
        const e = S.eigengap[d];
        const good = e.ok === e.runs;
        const col = good ? c.green : e.ok ? '#e9b44c' : c.red;
        return (
          <div
            key={d}
            className="rv"
            style={{
              display: 'grid',
              gridTemplateColumns: '150px 1fr 90px',
              gap: 22,
              alignItems: 'center',
              padding: '11px 0',
              borderTop: `1px solid ${c.rule}`,
              ...delay(0.7 + 0.08 * i),
            }}
          >
            <span>
              {d}
              <span style={{ display: 'block', fontSize: 16, color: c.muted, marginTop: 2 }}>
                k = {e.k} · k̂ = {e.khat42}
              </span>
            </span>
            <span style={{ height: 12, borderRadius: 6, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              <span
                className="gx"
                style={{
                  display: 'block',
                  height: '100%',
                  width: `${Math.max(2, (100 * e.ok) / e.runs)}%`,
                  background: col,
                  boxShadow: `0 0 12px ${col}`,
                  ...delay(1 + 0.08 * i),
                }}
              />
            </span>
            <span style={{ textAlign: 'right', color: col }}>
              <Count to={e.ok} wait={1 + 0.08 * i} />/{e.runs}
            </span>
          </div>
        );
      })}
    </div>
  </Shell>
);

const Cost: Page = () => {
  const ratio = (d: string, m: string) => Math.round(S.time[`${d}|${m}`] / S.time[`${d}|K-means`]);
  return (
    <Shell section="V · Thời gian chạy" bg={BG.cube}>
      <Left width={860} top={190}>
        <Kicker color={c.red}>Cái giá phải trả</Kicker>
        <Title>
          Phân rã trị riêng đặc: <Em color={c.red}>O(n³)</Em>
        </Title>
        <div style={{ display: 'flex', gap: 70, marginTop: 20 }}>
          <div>
            <Big color={c.red} size={150}>
              <Count to={ratio('Moons', 'shi_malik')} />–<Count to={ratio('Moons', 'unnormalized')} />×
            </Big>
            <Body style={{ fontSize: 28, marginTop: 10 }}>chậm hơn K-means trên Moons (n = 500)</Body>
          </div>
          <div>
            <Big color={c.red} size={150}>
              <Count to={ratio('Digits', 'shi_malik')} wait={0.9} />–<Count to={ratio('Digits', 'unnormalized')} wait={0.9} />×
            </Big>
            <Body style={{ fontSize: 28, marginTop: 10 }}>trên Digits (n = 1797)</Body>
          </div>
        </div>
        <Body style={{ fontSize: 30 }}>
          Bộ nhớ O(n²) cho ma trận đặc. Dữ liệu lớn: đồ thị k-NN là ma trận <Em>thưa</Em>, chỉ cần k vector riêng đầu
          bằng Lanczos (scipy.sparse.linalg.eigsh).
        </Body>
      </Left>
      <div
        className="fi"
        style={{
          position: 'absolute',
          left: CUBE_BOX.x + CUBE_BOX.w - 30,
          top: CUBE_BOX.y - 80,
          fontFamily: NUM,
          fontSize: 64,
          color: c.red,
          textShadow: glow(c.red, 30, '99'),
          ...delay(1.4),
        }}
      >
        n³
      </div>
      <Note className="fi" style={{ position: 'absolute', left: CUBE_BOX.x + CUBE_BOX.w + 30, top: CUBE_BOX.y + CUBE_BOX.h - 110, ...delay(1.6) }}>
        ~ n
      </Note>
      <Note className="fi" style={{ position: 'absolute', left: CUBE_BOX.x + CUBE_BOX.w - 10, top: CUBE_BOX.y + CUBE_BOX.h + 16, ...delay(1.6) }}>
        n
      </Note>
    </Shell>
  );
};

const Conclusion: Page = () => (
  <Shell section="Kết luận">
    <Left width={1680} top={190}>
      <Kicker>Trả lời ba câu hỏi</Kicker>
      <Title>
        Điều <Em>rút ra</Em>
      </Title>
      <div style={{ marginTop: 48 }}>
        <Steps>
          <Step>
            <Item n="01">
              Vector riêng mang thông tin cụm vì cụm lý tưởng là thành phần liên thông, và RatioCut / Ncut nới lỏng
              thành bài toán trị riêng.
            </Item>
          </Step>
          <Step>
            <Item n="02">
              L ứng với RatioCut, <Lrw /> và <Lsym /> ứng với Ncut. Khác biệt rõ khi bậc chênh lệch; NJW tốt nhất 6/8 bộ.
            </Item>
          </Step>
          <Step>
            <Item n="03">
              Rất nhạy với đồ thị và σ; eigengap chỉ chọn đúng k trên Wine. Cụm dạng khối thì cứ dùng K-means.
            </Item>
          </Step>
        </Steps>
      </div>
    </Left>
  </Shell>
);

const Limits: Page = () => {
  const [ref, n] = useRevealed();
  const run = S.circ.runs[n];
  const good = run.ari > 0.9;
  return (
    <Shell section="Kết luận · Hạn chế" bg={CIRC_BG[n]}>
      <Left width={800} top={190}>
        <Kicker color={c.red}>Hạn chế</Kicker>
        <Title size={72}>
          Tham số vẫn phải <Em color={c.red}>chọn tay</Em>
        </Title>
        <div style={{ marginTop: 36 }}>
          <Item n="01" size={28}>
            Cài đặt đặc O(n³): chỉ hợp vài nghìn điểm.
          </Item>
          <Item n="02" size={28}>
            σ, số láng giềng và k chọn tay; eigengap không cứu được.
          </Item>
          <Item n="03" size={28}>
            Kết quả dao động theo mẫu: độ lệch ARI tới 0.26. Chưa thử đồ thị ε.
          </Item>
        </div>
        <div ref={ref}>
          <Clicks n={S.circ.runs.length - 1} />
        </div>
      </Left>
      <div style={{ position: 'absolute', left: RIGHT.x, top: RIGHT.y - 30, width: RIGHT.w, textAlign: 'center' }}>
        <div
          aria-hidden
          className="fi"
          style={{
            position: 'absolute',
            inset: '-36px 20px -48px',
            background: 'radial-gradient(ellipse at center, rgba(7,8,12,0.9) 0%, rgba(7,8,12,0.86) 52%, rgba(7,8,12,0.45) 76%, rgba(7,8,12,0) 100%)',
            pointerEvents: 'none',
            ...delay(0.75),
          }}
        />
        <div
          className="rv"
          style={{
            position: 'relative',
            fontFamily: NUM,
            fontSize: 64,
            color: good ? c.blue : c.red,
            textShadow: glow(good ? c.blue : c.red, 30, '88'),
            ...delay(0.8),
          }}
        >
          σ = {run.sigma} · ARI <Count key={n} to={run.ari} digits={2} wait={n ? 0.3 : 1} dur={1.2} />
        </div>
        <Note className="rv" style={{ position: 'relative', ...delay(0.95) }}>
          Circles · NJW · đồ thị Gaussian · cùng dữ liệu, chỉ đổi σ
        </Note>
      </div>
    </Shell>
  );
};

const Future: Page = () => (
  <Shell section="Kết luận · Hướng phát triển" bg={BG.matrix}>
    <Left width={860} top={190}>
      <Kicker color={c.green}>Hướng phát triển</Kicker>
      <Title size={72}>
        Ma trận <Em color={c.green}>thưa</Em> và Lanczos
      </Title>
      <div style={{ marginTop: 36 }}>
        <Item n="01" size={28}>
          Ma trận thưa + eigsh, hoặc xấp xỉ Nyström: thoát O(n³).
        </Item>
        <Item n="02" size={28}>
          σ cục bộ cho từng điểm (Zelnik-Manor & Perona).
        </Item>
        <Item n="03" size={28}>
          Phân đoạn ảnh kiểu Shi–Malik, so sánh với DBSCAN.
        </Item>
      </div>
    </Left>
    <div
      className="fi"
      style={{ position: 'absolute', left: MAT_BOX.x, top: MAT_BOX.y + MAT_BOX.h + 24, width: MAT_BOX.w, ...delay(1) }}
    >
      <div style={{ fontFamily: NUM, fontSize: 56, color: c.green, textShadow: glow(c.green, 26, '88') }}>
        <Count to={(100 * NNZ) / (S.n * S.n)} digits={1} wait={1.2} />% ô khác 0
      </div>
      <Note>W của Moons (k-NN 10), hàng và cột sắp theo cụm</Note>
    </div>
  </Shell>
);

const PEOPLE = import.meta.glob('./assets/people/*.{jpg,png,webp}', { eager: true, import: 'default' }) as Record<
  string,
  string
>;
const photo = (id: string) => Object.entries(PEOPLE).find(([p]) => p.includes(`/${id}.`))?.[1];

const MainSource: Page = () => {
  const img = photo('luxburg');
  return (
    <Shell section="Tài liệu tham khảo · Nguồn chính">
      <div className="stg" style={{ position: 'absolute', left: PAD, top: 190, right: PAD }}>
        <Kicker>Nguồn chính của báo cáo</Kicker>
        <div style={{ display: 'flex', gap: 80, marginTop: 56, alignItems: 'flex-start' }}>
          <div
            style={{
              position: 'relative',
              flex: 'none',
              width: 340,
              height: 420,
              borderRadius: 3,
              overflow: 'hidden',
              background: '#10121a',
              border: `1px solid ${c.rule}`,
            }}
          >
            {img ? (
              <img
                src={img}
                alt="Ulrike von Luxburg"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  filter: 'grayscale(1) contrast(1.08) brightness(0.92)',
                }}
              />
            ) : (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'grid',
                  placeItems: 'center',
                  fontFamily: 'var(--osd-font-display)',
                  fontSize: 150,
                  color: 'rgba(238,235,228,0.18)',
                }}
              >
                UvL
              </div>
            )}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(rgba(126,166,255,0) 30%, rgba(126,166,255,0.35))',
                mixBlendMode: 'color',
              }}
            />
            {img && (
              <div
                style={{
                  position: 'absolute',
                  left: 10,
                  right: 10,
                  bottom: 8,
                  fontFamily: mono,
                  fontSize: 11,
                  lineHeight: 1.4,
                  color: 'rgba(238,235,228,0.6)',
                }}
              >
                Ảnh: machinelearningforscience.de (ĐH Tübingen)
              </div>
            )}
          </div>
          <div>
            <div
              style={{
                fontFamily: 'var(--osd-font-display)',
                fontSize: 84,
                lineHeight: 1.04,
                letterSpacing: '-0.02em',
              }}
            >
              <div style={{ fontSize: 130, lineHeight: 0.5, height: 50, color: c.blue, textShadow: glow(c.blue, 24, '88') }}>“</div>
              A Tutorial on <Em>Spectral Clustering</Em>
            </div>
            <div style={{ marginTop: 40, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <b style={{ fontSize: 34, fontWeight: 500 }}>Ulrike von Luxburg</b>
              <span style={{ fontFamily: mono, fontSize: 19, letterSpacing: '0.08em', color: c.muted }}>
                Statistics and Computing · 17(4): 395–416 · 2007
              </span>
            </div>
            <p style={{ margin: '36px 0 0', fontSize: 28, lineHeight: 1.5, color: c.soft, maxWidth: 1040 }}>
              Báo cáo đi theo đúng mạch của tutorial này: đồ thị tương đồng, ma trận Laplace, bài toán cắt, phép nới lỏng và
              góc nhìn bước ngẫu nhiên. Các tài liệu còn lại là bài gốc của từng ý.
            </p>
          </div>
        </div>
      </div>
    </Shell>
  );
};

const REFS = [
  { venue: 'Statistics and Computing', year: 2007, title: 'A Tutorial on Spectral Clustering', by: 'U. von Luxburg', main: true },
  { venue: 'IEEE TCAD', year: 1992, title: 'New Spectral Methods for Ratio Cut Partitioning and Clustering', by: 'L. Hagen, A. B. Kahng' },
  { venue: 'MFCS', year: 1993, title: 'Between Min Cut and Graph Bisection', by: 'D. Wagner, F. Wagner' },
  { venue: 'Journal of the ACM', year: 1997, title: 'A Simple Min-Cut Algorithm', by: 'M. Stoer, F. Wagner' },
  { venue: 'IEEE TPAMI', year: 2000, title: 'Normalized Cuts and Image Segmentation', by: 'J. Shi, J. Malik' },
  { venue: 'NIPS 14', year: 2001, title: 'On Spectral Clustering: Analysis and an Algorithm', by: 'A. Y. Ng, M. I. Jordan, Y. Weiss' },
  { venue: 'AISTATS', year: 2001, title: 'A Random Walks View of Spectral Segmentation', by: 'M. Meilă, J. Shi' },
  { venue: 'NIPS 17', year: 2004, title: 'Self-Tuning Spectral Clustering', by: 'L. Zelnik-Manor, P. Perona' },
];
const TILT = [-2.5, 2, 1.5, -1.5, -1, 2.5, -2, 1];

const References: Page = () => (
  <Shell section="Tài liệu tham khảo">
    <Left width={1680} top={170}>
      <Kicker>Tài liệu tham khảo</Kicker>
      <Title size={72}>
        Những bài báo <Em>đứng sau</Em> báo cáo
      </Title>
    </Left>
    {REFS.map((r, i) => (
      <div
        key={r.title}
        className="pop"
        style={{
          position: 'absolute',
          left: PAD + (i % 3) * 570 + (i % 2) * 20,
          top: 380 + Math.floor(i / 3) * 205 + ((i * 7) % 3) * 8,
          width: 500,
          padding: '18px 26px 16px',
          background: 'linear-gradient(#f3efe6, #e4ddcd)',
          color: '#1d1f24',
          borderRadius: 3,
          boxShadow: r.main
            ? `0 30px 60px -30px rgba(0,0,0,0.9), 0 0 0 3px ${c.blue}, 0 0 40px ${c.blue}88`
            : '0 30px 60px -30px rgba(0,0,0,0.9)',
          transform: `rotate(${TILT[i]}deg)`,
          ...delay(0.5 + 0.12 * i),
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontFamily: mono,
            fontSize: 14,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: '#6a6458',
            borderBottom: '1px solid #cfc7b4',
            paddingBottom: 8,
          }}
        >
          <b style={{ color: '#1d1f24', fontWeight: 600 }}>{r.main ? `★ ${r.venue}` : r.venue}</b>
          <span>{r.year}</span>
        </div>
        <p style={{ margin: '10px 0 0', fontFamily: 'var(--osd-font-display)', fontSize: 29, lineHeight: 1.12 }}>{r.title}</p>
        <div style={{ marginTop: 8, fontSize: 16, color: '#6a6458' }}>{r.by}</div>
      </div>
    ))}
    <Note className="fi" style={{ position: 'absolute', left: PAD + 2 * 570 + 20, top: 820, width: 480, ...delay(1.6) }}>
      ★ nguồn chính · đầy đủ trong report/references.bib
    </Note>
  </Shell>
);

const CLAUDE_ORANGE = '#d97757';

const logo = (src: string, alt: string) => <img src={src} alt={alt} style={{ width: 58, height: 58, display: 'block' }} />;

const ADVISORS = [
  {
    logo: logo(claudeLogo, 'Logo Claude'),
    name: 'Colody Caul',
    aka: 'a.k.a. Claude Code',
    color: CLAUDE_ORANGE,
    jobs: ['Hỗ trợ cài đặt thuật toán', 'Hỗ trợ dựng slide', 'Cố vấn nội dung'],
  },
  {
    logo: logo(geminiLogo, 'Logo Gemini'),
    name: 'Jane Me Nile',
    aka: 'a.k.a. Gemini',
    color: c.blue,
    jobs: ['Cố vấn phản biện báo cáo', 'Tìm lỗi trong báo cáo', 'Góp ý chỉnh sửa'],
  },
];

const Advisors: Page = () => (
  <Shell section="Lời cảm ơn · Cố vấn">
    <Left width={1680} top={170}>
      <Kicker>Lời cảm ơn đặc biệt</Kicker>
      <Title>
        Hai cố vấn <Em>làm việc không lương</Em>
      </Title>
    </Left>
    <div style={{ position: 'absolute', left: PAD, right: PAD, top: 410, display: 'flex', gap: 72 }}>
      {ADVISORS.map((a, i) => (
        <div
          key={a.name}
          className="rv"
          style={{
            flex: 1,
            padding: '40px 44px',
            background: 'rgba(14,16,22,0.82)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 'var(--osd-radius)',
            boxShadow: `0 40px 80px -40px rgba(0,0,0,0.9), 0 0 50px ${a.color}1f`,
            ...delay(0.5 + 0.25 * i),
          }}
        >
          <div style={{ display: 'flex', gap: 28, alignItems: 'center' }}>
            <div
              style={{
                flex: 'none',
                width: 96,
                height: 96,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                border: `2px solid ${a.color}`,
                boxShadow: glow(a.color, 30, '59'),
              }}
            >
              {a.logo}
            </div>
            <div>
              <div style={{ fontFamily: 'var(--osd-font-display)', fontSize: 52, lineHeight: 1 }}>{a.name}</div>
              <div style={{ marginTop: 12, fontFamily: mono, fontSize: 17, letterSpacing: '0.12em', color: c.muted }}>{a.aka}</div>
            </div>
          </div>
          {a.jobs.map((w) => (
            <div key={w} style={{ display: 'flex', gap: 14, marginTop: 18, fontSize: 28, lineHeight: 1.4, color: c.soft }}>
              <span style={{ color: a.color, fontFamily: mono }}>+</span>
              {w}
            </div>
          ))}
        </div>
      ))}
    </div>
    <Note className="fi" style={{ position: 'absolute', left: PAD, bottom: 120, ...delay(1.3) }}>
      Mọi sai sót còn lại trong đồ án thuộc về sinh viên. Không cố vấn nào bị hại trong quá trình thực hiện.
    </Note>
  </Shell>
);

const Demo: Page = () => (
  <Shell section="Demo · Tự tay thử">
    <Left width={900} top={230}>
      <Kicker>Quét để tự tay thử</Kicker>
      <Title>
        Spectral Clustering <span style={{ whiteSpace: 'nowrap' }}><Em>ngay trên trình duyệt</Em></span>
      </Title>
      <Body>Đổi bộ dữ liệu, σ, số láng giềng và số cụm K; tự vẽ cụm bằng cọ; đi qua từng bước X → W → U → T → nhãn cùng phổ trị riêng. Thuật toán viết lại bằng JavaScript và chạy ngay trên máy của các bạn.</Body>
      <Note style={{ marginTop: 48 }}>cs115-final-project-demo.vercel.app</Note>
    </Left>
    <div
      className="pop"
      style={{
        position: 'absolute',
        left: 1180,
        top: 250,
        width: 560,
        height: 560,
        padding: 12,
        boxSizing: 'border-box',
        background: '#ece9e4',
        borderRadius: 28,
        boxShadow: `0 40px 80px -40px rgba(0,0,0,0.9), 0 0 60px ${c.blue}40`,
        ...delay(0.6),
      }}
    >
      <img src={demoQr} alt="Mã QR tới website demo tương tác" style={{ width: '100%', height: '100%', display: 'block' }} />
    </div>
  </Shell>
);

const Repo: Page = () => (
  <Shell section="Mã nguồn · Báo cáo">
    <Left width={900} top={230}>
      <Kicker>Quét để xem toàn bộ đồ án</Kicker>
      <Title>
        Báo cáo, code và slide <Em>trên GitHub</Em>
      </Title>
      <Body>Báo cáo PDF (tiếng Việt và tiếng Anh), cài đặt Spectral Clustering từ đầu kèm tests, script tái lập mọi hình và bảng, và chính bộ slide này.</Body>
      <Note style={{ marginTop: 48 }}>github.com/K4doz/CS115.R11-UIT-25521505</Note>
    </Left>
    <div
      className="pop"
      style={{
        position: 'absolute',
        left: 1180,
        top: 250,
        width: 560,
        height: 560,
        padding: 12,
        boxSizing: 'border-box',
        background: '#ece9e4',
        borderRadius: 28,
        boxShadow: `0 40px 80px -40px rgba(0,0,0,0.9), 0 0 60px ${c.blue}40`,
        ...delay(0.6),
      }}
    >
      <img src={repoQr} alt="Mã QR tới repo GitHub của đồ án" style={{ width: '100%', height: '100%', display: 'block' }} />
    </div>
  </Shell>
);

const Thanks: Page = () => (
  <Shell section="Hỏi & đáp" bg={BG.cloud}>
    <div className="stg" style={{ position: 'absolute', left: 0, right: 0, top: 640, textAlign: 'center' }}>
      <h1
        style={{
          margin: 0,
          fontFamily: 'var(--osd-font-display)',
          fontWeight: 400,
          fontSize: 132,
          lineHeight: 1,
        }}
      >
        Cảm ơn <Em>cô và các bạn</Em>
      </h1>
      <p style={{ margin: '44px 0 0', fontSize: 36, lineHeight: 1.5, color: c.soft }}>Nếu có câu hỏi, các bạn cứ mạnh dạn hỏi, mình rất sẵn lòng giải đáp.</p>
    </div>
  </Shell>
);

export const meta: SlideMeta = {
  title: 'Final Project: Spectral Clustering',
  createdAt: '2026-12-04T09:31:34.344Z',
};

export default [
  Cover,
  Problem,
  KMeansFails,
  Idea,
  Questions,
  Roadmap6,
  Foundations,
  Graphs,
  Laplacian,
  Components,
  Normalized,
  MinCut,
  Cuts,
  Relax,
  NcutView,
  Algorithm,
  RowsU,
  RowsT,
  RowsH,
  Solved,
  Data,
  Method,
  Eval,
  Verify,
  Table,
  Sensitivity,
  Varied,
  Eigengap,
  Cost,
  Conclusion,
  Limits,
  Future,
  MainSource,
  References,
  Advisors,
  Demo,
  Repo,
  Thanks,
] satisfies Page[];

export const notes: (string | undefined)[] = [
  `Em chào cô và các bạn. Em là Phan Minh Quân, đề tài là Spectral Clustering.
Các hạt trên màn hình sẽ đi theo suốt bài: chúng là các điểm dữ liệu thật.`,
  `Bài toán: có n điểm nhưng không biết trước điểm nào thuộc nhóm nào, phải tự chia thành k cụm.
Bên phải lúc đầu chỉ là điểm trắng. [bấm] Màu hiện ra là 3 cụm cần tìm. Slide sau là ví dụ khó hơn: make_moons.`,
  `Thử K-means trước. ARI 0.45, tức chỉ hơn đoán bừa một chút.
Lý do: K-means gán theo tâm gần nhất, biên luôn là đường thẳng. Hai nửa trăng không lồi.`,
  `Ý tưởng của spectral clustering: bỏ khoảng cách toàn cục, chỉ giữ quan hệ láng giềng.
Mỗi điểm nối với 10 láng giềng gần nhất. Giờ phân cụm là cắt đồ thị.`,
  `Bài trả lời ba câu hỏi này. (bấm qua từng câu)`,
  `Lộ trình, cũng là xương sống của báo cáo: dữ liệu thành đồ thị, phân cụm thành bài toán cắt.
Bài toán cắt NP-hard, nên ta nới lỏng thành bài toán trị riêng, rồi dùng K-means làm tròn về nhãn.`,
  `Trước khi vào chi tiết, đây là bốn mảng toán mà cả bài dựa vào. Lý thuyết đồ thị cho ta ngôn ngữ: đỉnh, cạnh, bậc, thành phần liên thông, lát cắt. Đại số tuyến tính, cụ thể là định lý phổ, cho phép phân rã ma trận Laplace thành trị riêng và vector riêng trực chuẩn. Tối ưu giải thích vì sao phải nới lỏng: bài toán cắt cân bằng là NP-hard, nới lỏng ra thì Rayleigh–Ritz giải chính xác bằng trị riêng. Cuối cùng xác suất và lý thuyết nhiễu: Ncut chính là xác suất người đi ngẫu nhiên rời cụm, và Davis–Kahan bảo đảm dữ liệu có nhiễu thì vector riêng vẫn ít lệch. Bắt đầu với mảng đầu tiên: dựng đồ thị.`,
  `Ba cách dựng đồ thị. Báo cáo dùng k-NN làm mặc định vì tự thích nghi mật độ.
Đồ thị Gaussian thì phụ thuộc mạnh vào sigma, lát nữa sẽ thấy.`,
  `Ma trận Laplace L = D − W. Dạng toàn phương cho thấy fᵀLf nhỏ khi f trơn trên đồ thị.
Từ đó suy ra L nửa xác định dương, trị riêng nhỏ nhất bằng 0 ứng với vector toàn 1.`,
  `Mệnh đề quan trọng nhất: số trị riêng 0 bằng số thành phần liên thông, và không gian riêng sinh bởi vector chỉ thị.
Hình bên phải: Blobs có đúng 3 trị riêng gần 0. Đây là lý do vector riêng mang thông tin cụm.`,
  `Hai phiên bản chuẩn hóa. L_rw và L_sym đồng dạng nên cùng phổ.
Vector riêng lệch nhau thừa số D^{1/2}; giữ ý này, lát nữa nó giải thích bước chuẩn hóa hàng.`,
  `Cách tự nhiên nhất là MinCut. Nhưng trên dữ liệu thật, cắt nhỏ nhất thường chỉ tách một điểm ngoại lai.`,
  `Nên ta phạt phần nhỏ: RatioCut chia cho số điểm, Ncut chia cho tổng bậc.
Vấn đề: cả hai NP-hard.`,
  `Mẹo: viết RatioCut dưới dạng vết với ma trận chỉ thị H. (bấm) Bỏ ràng buộc rời rạc, chỉ giữ HᵀH = I.
(bấm) Theo Rayleigh–Ritz và Ky Fan, nghiệm là k vector riêng nhỏ nhất. Nghiệm liên tục nên cần K-means làm tròn.`,
  `Với Ncut, ràng buộc có thêm D, dẫn tới L_rw, tức Shi–Malik; đổi biến U = D^{1/2}H thì thành L_sym, tức NJW.
Góc nhìn bước ngẫu nhiên: Ncut nhỏ nghĩa là đi ngẫu nhiên hiếm khi nhảy sang cụm khác.`,
  `Thuật toán NJW năm bước. Ba biến thể chỉ khác ở bước 2 đến 4:
không chuẩn hóa dùng L, Shi–Malik dùng L_rw và bỏ bước 4, NJW dùng L_sym và chuẩn hóa hàng.`,
  `Vì sao NJW phải chuẩn hóa hàng? Đây là các hàng của U, đồ thị Gaussian sigma 0.2.
Mỗi cụm là một tia; độ dài tỉ lệ căn bậc của điểm. Điểm bậc nhỏ dồn về gốc, nơi hai tia gần nhau.`,
  `Chuẩn hóa hàng đưa mỗi tia về một điểm trên đường tròn đơn vị. Hai điểm cách nhau căn 2. K-means hết sai.`,
  `Shi–Malik dùng L_rw, không gian riêng sinh bởi chính vector chỉ thị, nên không cần chuẩn hóa.
Cài đặt: giải bài toán trị riêng suy rộng bằng eigh(L, D).`,
  `Quay lại Moons: NJW cho ARI 1.00, so với 0.45 của K-means.`,
  `Phần thực nghiệm. Đầu tiên là dữ liệu: 8 bộ. (bấm qua từng bộ)
Blobs, Varied có độ rộng cụm khác nhau, Aniso bị kéo dãn, Moons và Circles không lồi; Iris, Wine, Digits là dữ liệu thật, vẽ bằng PCA.`,
  `Phương pháp: em cài đặt ba biến thể Spectral Clustering chung một hàm, còn K-means cài đặt qua scikit-learn làm mốc.
Năm bước trong code khớp đúng năm bước của thuật toán; ba biến thể chỉ khác nhánh if.`,
  `Đánh giá bằng ARI: so nhãn dự đoán với nhãn thật theo từng cặp điểm.
(bấm) K-means: bảng chéo lệch, ARI 0.45. (bấm) NJW: khớp hoàn toàn, ARI 1. (bấm) Đổi tên hai nhãn, ARI vẫn 1: ARI không quan tâm tên cụm.`,
  `Trước khi so sánh, em kiểm chứng cài đặt, vì mọi kết luận phía sau dựa trên code tự viết.
7 test theo đúng các mệnh đề trong báo cáo, và Shi–Malik của em trùng sklearn 80/80 lần trên cùng ma trận W.`,
  `Bảng ARI dạng nhiệt: ô càng sáng ARI càng cao, viền sáng là tốt nhất hàng.
Spectral vượt xa trên Circles, Moons, Aniso. Trên Blobs, Iris, Wine thì K-means đủ tốt.`,
  `Độ nhạy: trên Circles, sigma chỉ đúng trong khoảng hẹp 0.05 đến 0.13. k-NN ổn định hơn nhưng quá 30 láng giềng thì hỏng.
Kết luận: chọn đồ thị quan trọng hơn chọn biến thể.`,
  `Khi bậc chênh lệch nhiều như Varied, chuẩn hóa mới thật sự có tác dụng: 0.57 so với 0.83 và 0.90.`,
  `Chọn k bằng eigengap: lý thuyết đẹp nhưng thực tế chỉ ổn định trên Wine. Phổ tăng đều, không có khoảng trống rõ.`,
  `Cái giá: O(n³), đường cong phía sau. Chậm hơn K-means 5–8 lần trên Moons, 18–23 lần trên Digits.
Dữ liệu lớn thì dùng ma trận thưa và Lanczos.`,
  `Tóm lại ba câu trả lời. (bấm qua từng ý)`,
  `Hạn chế lớn nhất là tham số chọn tay. Ví dụ Circles với NJW: (bấm) sigma 0.08 tách đúng hoàn toàn, (bấm) sigma 0.32 thì sụp về 0.`,
  `Hướng phát triển: ma trận W thật ra rất thưa, chỉ khoảng 2.4% ô khác 0, nên dùng eigsh hoặc Nyström.
Ngoài ra sigma cục bộ, và thử phân đoạn ảnh.`,
  `Nguồn chính là tutorial của Ulrike von Luxburg, 2007. Cả báo cáo đi theo mạch của bài này.`,
  `Còn đây là các bài gốc: Hagen–Kahng cho RatioCut, Shi–Malik cho Ncut, Ng–Jordan–Weiss cho NJW,
Meilă–Shi cho góc nhìn bước ngẫu nhiên, Zelnik-Manor–Perona cho sigma cục bộ.`,
  `Cuối cùng, cảm ơn hai cố vấn: Colody Caul, tức Claude Code, hỗ trợ cài đặt và làm slide; Jane Me Nile, tức Gemini, rà soát báo cáo ba vòng.
Mọi sai sót còn lại là của em.`,
  `Ngoài bộ slide, em có làm thêm một bản demo chạy ngay trên trình duyệt. Các bạn quét mã này để mở trên điện thoại: chọn bộ dữ liệu, kéo σ, đổi số cụm K, hoặc tự vẽ cụm bằng cọ, rồi xem Spectral và K-means chia khác nhau thế nào.`,
  `Toàn bộ báo cáo, code và slide nằm trên GitHub. Mọi người quét mã này để xem và tự chạy lại các thí nghiệm.`,
  `Em cảm ơn cô và các bạn đã lắng nghe. Em sẵn sàng nhận câu hỏi.`,
];
