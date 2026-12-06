/**
 * One full solve for the UI: spectral clustering + K-means baseline + ARI + drawable edges.
 * Runs inside the Web Worker (solver.worker.js), or on the main thread if workers are unavailable.
 */
import { spectralCluster, kMeansPlusPlus, adjustedRandIndex, SPECTRUM_SIZE } from './math.js';

const MAX_DRAWN_EDGES = 6000;
// Dense W/L at n points costs O(n²) memory and the solve grows fast; above this the spectrum is solved
// on evenly spaced landmark points and every other point takes the result of its nearest landmark.
export const SOLVE_MAX = 2000;

function nearestLandmark(points, idx) {
  const near = new Int32Array(points.length);
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    let best = 0;
    let bestD = Infinity;
    for (let a = 0; a < idx.length; a++) {
      const p = points[idx[a]];
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    near[i] = best;
  }
  return near;
}
const MIN_EDGE_WEIGHT = 0.12;

/** Strongest edges of W for the overlay; ties (k-NN weights are all 1) are sampled evenly, not by index. */
export function topEdges(W, max = MAX_DRAWN_EDGES) {
  const n = W.length;
  const all = [];
  for (let i = 0; i < n; i++) {
    const row = W[i];
    for (let j = i + 1; j < n; j++) {
      if (row[j] > MIN_EDGE_WEIGHT) all.push([i, j, row[j], ((i * 73856093) ^ (j * 19349663)) >>> 0]);
    }
  }
  if (all.length > max) {
    all.sort((a, b) => b[2] - a[2] || a[3] - b[3]);
    all.length = max;
  }
  return all.map(([i, j, w]) => [i, j, w]);
}

export function solveScene(req) {
  const { id, version, points, labels, k, variant, affinity, sigma, nNeighbors, seed } = req;
  const base = { id, version };
  if (points.length < k + 2) return { ...base, errorKey: 'errNeedPoints' };

  const t0 = performance.now();
  try {
    const n = points.length;
    const sampled = n > SOLVE_MAX;
    // stride sampling keeps landmarks stable while the user keeps painting
    const idx = sampled ? Array.from({ length: SOLVE_MAX }, (_, a) => Math.floor((a * n) / SOLVE_MAX)) : null;
    const res = spectralCluster(sampled ? idx.map((i) => points[i]) : points, {
      nClusters: k,
      variant,
      affinity,
      sigma,
      nNeighbors,
      seed,
    });
    const near = sampled ? nearestLandmark(points, idx) : null;
    const spread = (rows) => (sampled ? Array.from(near, (a) => rows[a]) : rows);
    const km = kMeansPlusPlus(points, k, 10, seed);
    const labelsOut = spread(res.labels);
    const edges = topEdges(res.W).map(([a, b, w]) => (sampled ? [idx[a], idx[b], w] : [a, b, w]));
    return {
      ...base,
      errorKey: null,
      sampled: sampled ? SOLVE_MAX : 0,
      labels: labelsOut,
      U: spread(res.U),
      T: spread(res.T),
      eigenvalues: res.eigenvalues.slice(0, SPECTRUM_SIZE),
      khat: res.khat,
      components: res.components,
      edges,
      kmLabels: km.labels,
      ariSpectral: adjustedRandIndex(labels, labelsOut),
      ariKmeans: adjustedRandIndex(labels, km.labels),
      solveMs: Math.max(1, Math.round(performance.now() - t0)),
    };
  } catch (err) {
    const isIsolated = err instanceof Error && /isolated|cô lập/i.test(err.message);
    if (!isIsolated) console.error('Spectral clustering error:', err);
    return { ...base, errorKey: isIsolated ? 'errIsolated' : 'errSolve' };
  }
}
