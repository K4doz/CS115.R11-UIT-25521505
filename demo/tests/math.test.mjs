import test from 'node:test';
import assert from 'node:assert/strict';

import {
  gaussianAffinity,
  knnAffinity,
  laplacian,
  eighSymmetric,
  spectralEmbedding,
  eigengapK,
  kMeansPlusPlus,
  spectralCluster,
  adjustedRandIndex,
  countConnectedComponents,
  smallestEigenpairs,
  SPECTRUM_SIZE,
} from '../js/math.js';
import { solveScene, topEdges } from '../js/solve.js';

import {
  generatePreset,
  makeMoons,
  makeCircles,
  makeBlobs,
  makeAniso,
  makeSpirals,
  appendCustomPoints,
} from '../js/datasets.js';

const approxEqual = (a, b, tol = 1e-8) => Math.abs(a - b) <= tol;

test('gaussianAffinity produces symmetric zero-diagonal matrix with values in (0, 1]', () => {
  const X = [
    [0, 0],
    [0, 1],
    [1, 0],
  ];
  const W = gaussianAffinity(X, 0.5);
  assert.equal(W.length, 3);
  for (let i = 0; i < 3; i++) {
    assert.equal(W[i][i], 0);
    for (let j = 0; j < 3; j++) {
      assert.ok(approxEqual(W[i][j], W[j][i], 1e-12));
      if (i !== j) {
        assert.ok(W[i][j] > 0 && W[i][j] <= 1);
      }
    }
  }
  assert.throws(() => gaussianAffinity(X, 0), /sigma/i);
});

test('knnAffinity builds symmetric mutual-or-one-way k-NN graph with zero diagonal', () => {
  const X = [
    [0, 0],
    [0.1, 0],
    [2, 0],
    [2.1, 0],
  ];
  const W = knnAffinity(X, 1);
  for (let i = 0; i < 4; i++) {
    assert.equal(W[i][i], 0);
    const rowSum = W[i].reduce((s, v) => s + v, 0);
    assert.ok(rowSum >= 1);
    for (let j = 0; j < 4; j++) {
      assert.equal(W[i][j], W[j][i]);
    }
  }
  assert.equal(W[0][1], 1);
  assert.equal(W[2][3], 1);
  assert.equal(W[0][2], 0);
});

test('laplacian satisfies mathematical invariants for unnormalized, sym, and rw', () => {
  const X = [
    [0, 0],
    [0.2, 0.1],
    [1.0, 0.9],
    [1.1, 1.0],
  ];
  const W = gaussianAffinity(X, 0.6);

  const L = laplacian(W, 'unnormalized');
  const Lsym = laplacian(W, 'sym');
  const Lrw = laplacian(W, 'rw');

  for (let i = 0; i < 4; i++) {
    const sumL = L[i].reduce((s, v) => s + v, 0);
    const sumRw = Lrw[i].reduce((s, v) => s + v, 0);
    assert.ok(approxEqual(sumL, 0, 1e-10));
    assert.ok(approxEqual(sumRw, 0, 1e-10));
    for (let j = 0; j < 4; j++) {
      assert.ok(approxEqual(L[i][j], L[j][i], 1e-12));
      assert.ok(approxEqual(Lsym[i][j], Lsym[j][i], 1e-12));
    }
  }

  // Isolated vertex throws clear error
  const isolatedW = [
    [0, 0],
    [0, 0],
  ];
  assert.throws(() => laplacian(isolatedW, 'sym'), /isolated|cô lập/i);
});

test('eighSymmetric reconstructs A = V diag(lambda) V^T with orthonormal eigenvectors', () => {
  const n = 25;
  const A = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      const val = Math.sin((i + 1) * 1.7 + (j + 1) * 0.9) * 2.5;
      A[i][j] = val;
      A[j][i] = val;
    }
  }

  const { eigenvalues, eigenvectors } = eighSymmetric(A);

  // Sorted ascending
  for (let i = 0; i < n - 1; i++) {
    assert.ok(eigenvalues[i] <= eigenvalues[i + 1] + 1e-10);
  }

  // Orthonormality V^T V = I
  for (let p = 0; p < n; p++) {
    for (let q = 0; q < n; q++) {
      let dot = 0;
      for (let i = 0; i < n; i++) {
        dot += eigenvectors[i][p] * eigenvectors[i][q];
      }
      assert.ok(approxEqual(dot, p === q ? 1 : 0, 1e-9));
    }
  }

  // Reconstruction A = V Lambda V^T
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let recon = 0;
      for (let k = 0; k < n; k++) {
        recon += eigenvectors[i][k] * eigenvalues[k] * eigenvectors[j][k];
      }
      assert.ok(approxEqual(recon, A[i][j], 1e-8));
    }
  }
});

test('spectralEmbedding matches NJW unit-row-norm and Shi-Malik generalized eigenproblem', () => {
  const { points } = makeBlobs(36, 0.05, 42);
  const W = gaussianAffinity(points, 0.4);
  const L = laplacian(W, 'unnormalized');
  const d = W.map((row) => row.reduce((s, v) => s + v, 0));

  // NJW: rows on unit sphere
  const njw = spectralEmbedding(W, 3, 'njw');
  assert.equal(njw.T.length, 36);
  for (const row of njw.T) {
    const norm = Math.hypot(...row);
    assert.ok(approxEqual(norm, 1.0, 1e-9));
  }

  // Shi-Malik: L u = lambda D u
  const sm = spectralEmbedding(W, 3, 'shi_malik');
  for (let col = 0; col < 3; col++) {
    const lam = sm.eigenvalues[col];
    for (let i = 0; i < 36; i++) {
      let lu = 0;
      for (let j = 0; j < 36; j++) {
        lu += L[i][j] * sm.U[j][col];
      }
      const ldu = lam * d[i] * sm.U[i][col];
      assert.ok(approxEqual(lu, ldu, 1e-8));
    }
  }
});

test('eigengapK and countConnectedComponents identify cluster structure accurately', () => {
  const { points } = makeBlobs(60, 0.04, 42);
  const W = gaussianAffinity(points, 0.22);
  const { eigenvalues } = spectralEmbedding(W, 3, 'njw');
  assert.equal(eigengapK(eigenvalues, 8), 3);

  const Wdisc = [
    [0, 1, 0, 0],
    [1, 0, 0, 0],
    [0, 0, 0, 1],
    [0, 0, 1, 0],
  ];
  assert.equal(countConnectedComponents(Wdisc), 2);
});

test('adjustedRandIndex handles permutations and Spectral NJW beats K-means on Moons & Circles', () => {
  assert.ok(approxEqual(adjustedRandIndex([0, 0, 1, 1], [1, 1, 0, 0]), 1.0, 1e-12));
  assert.equal(adjustedRandIndex([0, 0, 0], [0, 0, 0]), 1.0);

  const moons = makeMoons(160, 0.06, 42);
  const specMoons = spectralCluster(moons.points, {
    nClusters: 2,
    variant: 'njw',
    affinity: 'rbf',
    sigma: 0.14,
    seed: 42,
  });
  const kmMoons = kMeansPlusPlus(moons.points, 2, 10, 42);
  const ariSpecMoons = adjustedRandIndex(moons.labels, specMoons.labels);
  const ariKmMoons = adjustedRandIndex(moons.labels, kmMoons.labels);
  assert.ok(ariSpecMoons > 0.95, `Expected NJW ARI > 0.95 on Moons, got ${ariSpecMoons}`);
  assert.ok(ariSpecMoons > ariKmMoons + 0.25);

  const circles = makeCircles(160, 0.04, 42);
  const specCirc = spectralCluster(circles.points, {
    nClusters: 2,
    variant: 'njw',
    affinity: 'rbf',
    sigma: 0.14,
    seed: 42,
  });
  const kmCirc = kMeansPlusPlus(circles.points, 2, 10, 42);
  assert.equal(adjustedRandIndex(circles.labels, specCirc.labels), 1.0);
  assert.ok(adjustedRandIndex(circles.labels, kmCirc.labels) < 0.15);
});

test('dataset generators and appendCustomPoints preserve immutability', () => {
  const aniso = makeAniso(90, 0.05, 42);
  const spirals = makeSpirals(90, 0.03, 42);
  assert.equal(aniso.points.length, 90);
  assert.equal(spirals.points.length, 90);

  const originalLen = aniso.points.length;
  const next = appendCustomPoints(aniso, [[0.2, 0.3], [0.25, 0.32]], -1);
  assert.equal(aniso.points.length, originalLen);
  assert.equal(next.points.length, originalLen + 2);
  assert.equal(next.hasCustomPoints, true);
});

// Lanczos (n > 300) must agree with the dense solver, including the degenerate noise = 0 data
// where eigenvalues repeat and a single Krylov sequence would miss copies.
test('smallestEigenpairs (Lanczos) matches dense eighSymmetric on n > 300', () => {
  const cases = [
    ['moons', 0.06, 'rbf'],
    ['circles', 0, 'rbf'],
    ['blobs', 0, 'rbf'],
    ['spirals', 0.06, 'knn'],
  ];
  for (const [id, noise, aff] of cases) {
    const ds = generatePreset(id, 360, noise, 42);
    const W = aff === 'knn' ? knnAffinity(ds.points, ds.suggestedKnn) : gaussianAffinity(ds.points, ds.suggestedSigma);
    const L = laplacian(W, 'sym');
    const dense = eighSymmetric(L);
    const part = smallestEigenpairs(L, SPECTRUM_SIZE);
    assert.equal(part.eigenvalues.length, SPECTRUM_SIZE);
    for (let i = 0; i < SPECTRUM_SIZE; i++) {
      assert.ok(approxEqual(part.eigenvalues[i], dense.eigenvalues[i], 1e-7), `${id}/${noise}: λ${i + 1} ${part.eigenvalues[i]} vs ${dense.eigenvalues[i]}`);
    }
    // eigenvectors: ||L v - λ v|| small and orthonormal columns
    const n = L.length;
    for (let c = 0; c < 4; c++) {
      let res = 0;
      for (let r = 0; r < n; r++) {
        let s = 0;
        for (let j = 0; j < n; j++) s += L[r][j] * part.eigenvectors[j][c];
        res += (s - part.eigenvalues[c] * part.eigenvectors[r][c]) ** 2;
      }
      assert.ok(Math.sqrt(res) < 1e-6, `${id}: residual ${Math.sqrt(res)}`);
    }
  }
});

test('every preset separates at n = 400 with its default parameters', () => {
  for (const id of ['moons', 'circles', 'blobs', 'aniso', 'spirals']) {
    const ds = generatePreset(id, 400, 0.06, 42);
    const res = spectralCluster(ds.points, { nClusters: ds.defaultK, sigma: ds.suggestedSigma });
    assert.ok(adjustedRandIndex(ds.labels, res.labels) > 0.95, id);
  }
});

test('solveScene handles K = 1 and K = 20 and returns at most SPECTRUM_SIZE eigenvalues', () => {
  const ds = generatePreset('blobs', 500, 0.06, 42);
  const base = { id: 1, version: 0, points: ds.points, labels: ds.labels, variant: 'njw', affinity: 'rbf', sigma: 0.22, nNeighbors: 10, seed: 42 };
  const one = solveScene({ ...base, k: 1 });
  assert.equal(one.errorKey, null);
  assert.equal(new Set(one.labels).size, 1);
  const twenty = solveScene({ ...base, k: 20 });
  assert.equal(twenty.errorKey, null);
  assert.equal(new Set(twenty.labels).size, 20);
  assert.equal(twenty.eigenvalues.length, SPECTRUM_SIZE);
  assert.equal(solveScene({ ...base, points: ds.points.slice(0, 5), labels: ds.labels.slice(0, 5), k: 4 }).errorKey, 'errNeedPoints');
});

test('topEdges caps the edge list and samples ties across the whole graph', () => {
  const ds = generatePreset('moons', 1000, 0.06, 42);
  const W = knnAffinity(ds.points, 10); // every weight is 1: all ties
  const edges = topEdges(W, 2000);
  assert.equal(edges.length, 2000);
  const maxI = Math.max(...edges.map(([i]) => i));
  assert.ok(maxI > 900, `ties must not be cut by index order (max i = ${maxI})`);
});

test('solveScene above SOLVE_MAX solves on landmarks and labels every point', () => {
  const ds = generatePreset('moons', 2500, 0.06, 42);
  const res = solveScene({ id: 1, version: 0, points: ds.points, labels: ds.labels, k: 2, variant: 'njw', affinity: 'rbf', sigma: 0.14, nNeighbors: 10, seed: 42 });
  assert.equal(res.errorKey, null);
  assert.equal(res.sampled, 2000);
  assert.equal(res.labels.length, 2500);
  assert.equal(res.U.length, 2500);
  assert.ok(res.ariSpectral > 0.95, `ARI ${res.ariSpectral}`);
  assert.ok(res.edges.every(([i, j]) => i < 2500 && j < 2500));
});
