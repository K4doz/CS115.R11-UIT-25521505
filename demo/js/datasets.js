/**
 * Deterministic synthetic dataset generators normalized near [-0.85, 0.85]^2
 * plus immutable custom-point appending for interactive brush mode.
 */

function createRng(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createGaussian(seed = 42) {
  const rng = createRng(seed);
  return () => {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
}

export function makeMoons(n = 180, noise = 0.06, seed = 42) {
  const gauss = createGaussian(seed);
  const half = Math.floor(n / 2);
  const points = [];
  const labels = [];

  for (let i = 0; i < n; i++) {
    const isLower = i >= half;
    const count = isLower ? n - half : half;
    const idx = isLower ? i - half : i;
    const t = (idx / Math.max(1, count - 1)) * Math.PI;
    const rawX = isLower ? 1 - Math.cos(t) : Math.cos(t);
    const rawY = isLower ? 0.32 - Math.sin(t) : Math.sin(t);
    const x = (rawX - 0.5) / 1.5 + gauss() * noise * 0.55;
    const y = (rawY - 0.16) / 1.4 + gauss() * noise * 0.55;
    points.push([x, y]);
    labels.push(isLower ? 1 : 0);
  }

  return {
    id: 'moons',
    points,
    labels,
    defaultK: 2,
    suggestedSigma: 0.14,
    suggestedKnn: 10,
    hasCustomPoints: false,
  };
}

export function makeCircles(n = 180, noise = 0.04, seed = 42) {
  const gauss = createGaussian(seed);
  const outerCount = Math.floor(n / 2);
  const points = [];
  const labels = [];

  for (let i = 0; i < n; i++) {
    const isInner = i >= outerCount;
    const count = isInner ? n - outerCount : outerCount;
    const idx = isInner ? i - outerCount : i;
    const angle = (idx / count) * Math.PI * 2;
    const radius = isInner ? 0.32 : 0.76;
    const x = Math.cos(angle) * radius + gauss() * noise;
    const y = Math.sin(angle) * radius + gauss() * noise;
    points.push([x, y]);
    labels.push(isInner ? 1 : 0);
  }

  return {
    id: 'circles',
    points,
    labels,
    defaultK: 2,
    suggestedSigma: 0.1,
    suggestedKnn: 10,
    hasCustomPoints: false,
  };
}

export function makeBlobs(n = 180, noise = 0.05, seed = 42) {
  const gauss = createGaussian(seed);
  const centers = [
    [-0.56, -0.38],
    [0.56, -0.38],
    [0.0, 0.56],
  ];
  const spread = noise * 1.8;
  const points = [];
  const labels = [];

  for (let i = 0; i < n; i++) {
    const c = i % centers.length;
    const [cx, cy] = centers[c];
    points.push([cx + gauss() * spread, cy + gauss() * spread]);
    labels.push(c);
  }

  return {
    id: 'blobs',
    points,
    labels,
    defaultK: 3,
    suggestedSigma: 0.22,
    suggestedKnn: 12,
    hasCustomPoints: false,
  };
}

export function makeAniso(n = 180, noise = 0.05, seed = 42) {
  const gauss = createGaussian(seed);
  const angle = Math.PI * 0.28;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const offsets = [-0.46, 0.0, 0.46];
  const major = 0.36;
  const minor = 0.04 + noise * 0.55;
  const points = [];
  const labels = [];

  for (let i = 0; i < n; i++) {
    const c = i % 3;
    const u = gauss() * major;
    const v = offsets[c] + gauss() * minor;
    const x = Math.max(-0.92, Math.min(0.92, u * cosA - v * sinA));
    const y = Math.max(-0.92, Math.min(0.92, u * sinA + v * cosA));
    points.push([x, y]);
    labels.push(c);
  }

  return {
    id: 'aniso',
    points,
    labels,
    defaultK: 3,
    suggestedSigma: 0.13,
    suggestedKnn: 10,
    hasCustomPoints: false,
  };
}

export function makeSpirals(n = 200, noise = 0.03, seed = 42) {
  const gauss = createGaussian(seed);
  const half = Math.floor(n / 2);
  const points = [];
  const labels = [];

  for (let i = 0; i < n; i++) {
    const arm = i >= half ? 1 : 0;
    const count = arm === 1 ? n - half : half;
    const idx = arm === 1 ? i - half : i;
    const u = idx / Math.max(1, count - 1);
    const radius = 0.1 + 0.68 * u;
    const theta = 2.6 * Math.PI * u + arm * Math.PI;
    // arms are 0.26 apart radially; heavier noise makes them touch and no σ separates them
    const x = Math.cos(theta) * radius + gauss() * noise * 0.4;
    const y = Math.sin(theta) * radius + gauss() * noise * 0.4;
    points.push([x, y]);
    labels.push(arm);
  }

  return {
    id: 'spirals',
    points,
    labels,
    defaultK: 2,
    suggestedSigma: 0.04,
    suggestedKnn: 8,
    hasCustomPoints: false,
  };
}

export function makeEmptyDataset() {
  return {
    id: 'custom',
    points: [],
    labels: [],
    defaultK: 2,
    suggestedSigma: 0.16,
    suggestedKnn: 8,
    hasCustomPoints: true,
  };
}

export function generatePreset(id, n = 180, noise = 0.05, seed = 42) {
  switch (id) {
    case 'moons':
      return makeMoons(n, noise, seed);
    case 'circles':
      return makeCircles(n, noise, seed);
    case 'blobs':
      return makeBlobs(n, noise, seed);
    case 'aniso':
      return makeAniso(n, noise, seed);
    case 'spirals':
      return makeSpirals(n, noise, seed);
    case 'custom':
    default:
      return makeEmptyDataset();
  }
}

export function appendCustomPoints(dataset, newCoords, label = -1) {
  const cloned = newCoords.map(([x, y]) => [x, y]);
  const addedLabels = cloned.map(() => label);
  return {
    ...dataset,
    points: [...dataset.points, ...cloned],
    labels: [...dataset.labels, ...addedLabels],
    hasCustomPoints: true,
  };
}
