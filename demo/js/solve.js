/**
 * One full solve for the UI: spectral clustering + K-means baseline + ARI + drawable edges.
 * Runs inside the Web Worker (solver.worker.js), or on the main thread if workers are unavailable.
 */
import { spectralCluster, kMeansPlusPlus, adjustedRandIndex, SPECTRUM_SIZE } from './math.js';

const MAX_DRAWN_EDGES = 6000;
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
    const res = spectralCluster(points, { nClusters: k, variant, affinity, sigma, nNeighbors, seed });
    const km = kMeansPlusPlus(points, k, 10, seed);
    return {
      ...base,
      errorKey: null,
      labels: res.labels,
      U: res.U,
      T: res.T,
      eigenvalues: res.eigenvalues.slice(0, SPECTRUM_SIZE),
      khat: res.khat,
      components: res.components,
      edges: topEdges(res.W),
      kmLabels: km.labels,
      ariSpectral: adjustedRandIndex(labels, res.labels),
      ariKmeans: adjustedRandIndex(labels, km.labels),
      solveMs: Math.max(1, Math.round(performance.now() - t0)),
    };
  } catch (err) {
    const isIsolated = err instanceof Error && /isolated|cô lập/i.test(err.message);
    if (!isIsolated) console.error('Spectral clustering error:', err);
    return { ...base, errorKey: isIsolated ? 'errIsolated' : 'errSolve' };
  }
}
