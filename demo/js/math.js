/**
 * Pure-JS Spectral Clustering engine mirroring code/src/spectral.py.
 * Uses Float64Array internally for machine-precision symmetric eigendecomposition
 * (Householder tridiagonalization + implicit QL with Wilkinson shift).
 */

const EPS_DEGREE = 1e-12;
const EPS_ZERO = 1e-12;
const MAX_QL_ITER = 60;
const MAX_KMEANS_ITER = 60;

function createRng(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sqDist(a, b) {
  let sum = 0;
  for (let d = 0; d < a.length; d++) {
    const diff = a[d] - b[d];
    sum += diff * diff;
  }
  return sum;
}

export function gaussianAffinity(X, sigma) {
  if (!Array.isArray(X) || X.length < 2) {
    throw new Error('X must be an array of at least 2 points.');
  }
  if (typeof sigma !== 'number' || !Number.isFinite(sigma) || sigma <= 0) {
    throw new Error('Invalid sigma: sigma must be a finite number > 0.');
  }
  const n = X.length;
  const invTwoSigmaSq = 1 / (2 * sigma * sigma);
  const W = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const w = Math.exp(-sqDist(X[i], X[j]) * invTwoSigmaSq);
      W[i][j] = w;
      W[j][i] = w;
    }
  }
  return W;
}

export function knnAffinity(X, nNeighbors) {
  if (!Array.isArray(X) || X.length < 2) {
    throw new Error('X must be an array of at least 2 points.');
  }
  if (typeof nNeighbors !== 'number' || !Number.isFinite(nNeighbors) || nNeighbors < 1) {
    throw new Error('Invalid nNeighbors: must be >= 1.');
  }
  const n = X.length;
  const k = Math.min(Math.max(1, Math.floor(nNeighbors)), n - 1);
  const W = Array.from({ length: n }, () => new Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    const dists = [];
    for (let j = 0; j < n; j++) {
      if (i !== j) dists.push({ j, d: sqDist(X[i], X[j]) });
    }
    dists.sort((a, b) => a.d - b.d);
    for (let m = 0; m < k; m++) {
      const j = dists[m].j;
      W[i][j] = 1;
      W[j][i] = 1;
    }
  }
  return W;
}

function rowDegrees(W) {
  const n = W.length;
  const deg = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const row = W[i];
    for (let j = 0; j < n; j++) s += row[j];
    if (!(s > EPS_DEGREE)) {
      throw new Error('Graph has isolated vertex (đỉnh cô lập, degree 0); increase sigma or nNeighbors.');
    }
    deg[i] = s;
  }
  return deg;
}

export function laplacian(W, kind = 'unnormalized') {
  const n = W.length;
  const d = rowDegrees(W);
  const L = Array.from({ length: n }, () => new Array(n).fill(0));

  if (kind === 'unnormalized') {
    for (let i = 0; i < n; i++) {
      L[i][i] = d[i];
      for (let j = i + 1; j < n; j++) {
        const v = -W[i][j];
        L[i][j] = v;
        L[j][i] = v;
      }
    }
    return L;
  }

  if (kind === 'sym') {
    const invSqrt = new Float64Array(n);
    for (let i = 0; i < n; i++) invSqrt[i] = 1 / Math.sqrt(d[i]);
    for (let i = 0; i < n; i++) {
      L[i][i] = 1 - W[i][i] * invSqrt[i] * invSqrt[i];
      for (let j = i + 1; j < n; j++) {
        const v = -0.5 * (W[i][j] + W[j][i]) * invSqrt[i] * invSqrt[j];
        L[i][j] = v;
        L[j][i] = v;
      }
    }
    return L;
  }

  if (kind === 'rw') {
    for (let i = 0; i < n; i++) {
      const invD = 1 / d[i];
      for (let j = 0; j < n; j++) {
        L[i][j] = (i === j ? 1 : 0) - W[i][j] * invD;
      }
    }
    return L;
  }

  throw new Error(`Unsupported Laplacian kind: ${kind}`);
}

/**
 * Symmetric eigendecomposition via JAMA/EISPACK tred2 + tql2.
 * Returns ascending eigenvalues and eigenvectors[row][col].
 */
export function eighSymmetric(A) {
  const n = A.length;
  if (n === 0) return { eigenvalues: [], eigenvectors: [] };
  const V = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      V[i * n + j] = 0.5 * (A[i][j] + A[j][i]);
    }
  }
  const d = new Float64Array(n);
  const e = new Float64Array(n);

  // Householder reduction to tridiagonal form (tred2)
  for (let j = 0; j < n; j++) d[j] = V[(n - 1) * n + j];

  for (let i = n - 1; i > 0; i--) {
    let scale = 0;
    let h = 0;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);

    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) {
        d[j] = V[(i - 1) * n + j];
        V[i * n + j] = 0;
        V[j * n + i] = 0;
      }
    } else {
      for (let k = 0; k < i; k++) {
        d[k] /= scale;
        h += d[k] * d[k];
      }
      let f = d[i - 1];
      let g = Math.sqrt(h);
      if (f > 0) g = -g;
      e[i] = scale * g;
      h -= f * g;
      d[i - 1] = f - g;
      for (let j = 0; j < i; j++) e[j] = 0;

      for (let j = 0; j < i; j++) {
        f = d[j];
        V[j * n + i] = f;
        g = e[j] + V[j * n + j] * f;
        for (let k = j + 1; k <= i - 1; k++) {
          g += V[k * n + j] * d[k];
          e[k] += V[k * n + j] * f;
        }
        e[j] = g;
      }
      f = 0;
      for (let j = 0; j < i; j++) {
        e[j] /= h;
        f += e[j] * d[j];
      }
      const hh = f / (h + h);
      for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) {
        f = d[j];
        g = e[j];
        for (let k = j; k <= i - 1; k++) {
          V[k * n + j] -= f * e[k] + g * d[k];
        }
        d[j] = V[(i - 1) * n + j];
        V[i * n + j] = 0;
      }
    }
    d[i] = h;
  }

  for (let i = 0; i < n - 1; i++) {
    V[(n - 1) * n + i] = V[i * n + i];
    V[i * n + i] = 1;
    const h = d[i + 1];
    if (h !== 0) {
      for (let k = 0; k <= i; k++) d[k] = V[k * n + (i + 1)] / h;
      for (let j = 0; j <= i; j++) {
        let g = 0;
        for (let k = 0; k <= i; k++) g += V[k * n + (i + 1)] * V[k * n + j];
        for (let k = 0; k <= i; k++) V[k * n + j] -= g * d[k];
      }
    }
    for (let k = 0; k <= i; k++) V[k * n + (i + 1)] = 0;
  }
  for (let j = 0; j < n; j++) {
    d[j] = V[(n - 1) * n + j];
    V[(n - 1) * n + j] = 0;
  }
  V[(n - 1) * n + (n - 1)] = 1;
  e[0] = 0;

  // Symmetric tridiagonal QL algorithm (tql2)
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;

  let f = 0;
  let tst1 = 0;
  const eps = 2 ** -52;

  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n) {
      if (Math.abs(e[m]) <= eps * tst1) break;
      m++;
    }
    if (m > l) {
      let iter = 0;
      do {
        iter++;
        if (iter > MAX_QL_ITER) break;
        let g = d[l];
        let p = (d[l + 1] - g) / (2 * e[l]);
        let r = Math.hypot(p, 1);
        if (p < 0) r = -r;
        d[l] = e[l] / (p + r);
        d[l + 1] = e[l] * (p + r);
        const dl1 = d[l + 1];
        let h = g - d[l];
        for (let i = l + 2; i < n; i++) d[i] -= h;
        f += h;

        p = d[m];
        let c = 1;
        let c2 = 1;
        let c3 = 1;
        const el1 = e[l + 1];
        let s = 0;
        let s2 = 0;
        for (let i = m - 1; i >= l; i--) {
          c3 = c2;
          c2 = c;
          s2 = s;
          g = c * e[i];
          h = c * p;
          r = Math.hypot(p, e[i]);
          e[i + 1] = s * r;
          s = e[i] / r;
          c = p / r;
          p = c * d[i] - s * g;
          d[i + 1] = h + s * (c * g + s * d[i]);
          for (let k = 0; k < n; k++) {
            h = V[k * n + (i + 1)];
            V[k * n + (i + 1)] = s * V[k * n + i] + c * h;
            V[k * n + i] = c * V[k * n + i] - s * h;
          }
        }
        p = (-s * s2 * c3 * el1 * e[l]) / dl1;
        e[l] = s * p;
        d[l] = c * p;
      } while (Math.abs(e[l]) > eps * tst1);
    }
    d[l] += f;
    e[l] = 0;
  }

  // Sort ascending
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => d[a] - d[b]);
  const eigenvalues = order.map((idx) => (Math.abs(d[idx]) < 1e-14 ? 0 : d[idx]));
  const eigenvectors = Array.from({ length: n }, (_, row) =>
    order.map((col) => V[row * n + col]),
  );
  return { eigenvalues, eigenvectors };
}

// ── Partial eigensolver: only the m smallest eigenpairs ──
// Dense tred2/tql2 is O(n³) (~3 s at n = 1000 in the browser). The demo needs at most SPECTRUM_SIZE pairs,
// so above DENSE_MAX_N it uses Lanczos with full reorthogonalization instead (O(n²) per step).
export const SPECTRUM_SIZE = 20;
const DENSE_MAX_N = 300;
const MAX_VERIFY_ROUNDS = 6;

const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
const axpy = (alpha, x, y) => {
  for (let i = 0; i < y.length; i++) y[i] += alpha * x[i];
};

function orthogonalize(w, basis) {
  for (let pass = 0; pass < 2; pass++) {
    for (const v of basis) axpy(-dot(v, w), v, w);
  }
}

function randomUnitOrthogonal(n, basis, rng) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const q = new Float64Array(n);
    for (let i = 0; i < n; i++) q[i] = rng() - 0.5;
    orthogonalize(q, basis);
    const nrm = Math.sqrt(dot(q, q));
    if (nrm > 1e-8) {
      for (let i = 0; i < n; i++) q[i] /= nrm;
      return q;
    }
  }
  return null;
}

function tridiagRitz(alpha, beta) {
  const m = alpha.length;
  const T = Array.from({ length: m }, () => new Array(m).fill(0));
  for (let i = 0; i < m; i++) {
    T[i][i] = alpha[i];
    if (i + 1 < m) {
      T[i][i + 1] = beta[i];
      T[i + 1][i] = beta[i];
    }
  }
  return eighSymmetric(T);
}

/**
 * Lanczos for the `want` smallest eigenpairs of A restricted to the complement of `locked`.
 * Returns null if it has not converged within LANCZOS_MAX_STEPS (caller falls back to dense).
 * An invariant Krylov space ends the run early; eigenvalues it could not reach are what the
 * caller's verification pass looks for.
 */
const LANCZOS_MAX_STEPS = 420;

function lanczosSmallest(matvec, n, want, locked, rng, tol) {
  const Q = [];
  const alpha = [];
  const beta = [];
  const space = n - locked.length;
  let q = randomUnitOrthogonal(n, locked, rng);
  if (!q || space < 1) return [];
  const w = new Float64Array(n);
  let nextCheck = Math.max(want + 6, 16);
  let converged = false;

  for (let j = 0; j < Math.min(space, LANCZOS_MAX_STEPS); j++) {
    Q.push(q);
    matvec(q, w);
    const a = dot(q, w);
    axpy(-a, q, w);
    if (j > 0) axpy(-beta[j - 1], Q[j - 1], w);
    orthogonalize(w, locked);
    orthogonalize(w, Q);
    alpha.push(a);
    const b = Math.sqrt(dot(w, w));
    if (j + 1 === space) {
      converged = true; // the whole complement is spanned: Ritz pairs are exact
      break;
    }

    if (b <= tol) {
      if (j + 1 >= want) {
        converged = true;
        break;
      }
      q = randomUnitOrthogonal(n, locked.concat(Q), rng);
      if (!q) {
        converged = true;
        break;
      }
      beta.push(0);
      continue;
    }
    // Ritz checks cost O(j³), so space them geometrically
    if (j + 1 >= nextCheck) {
      nextCheck = Math.ceil((j + 1) * 1.3);
      const { eigenvectors: S } = tridiagRitz(alpha, beta);
      let ok = true;
      for (let i = 0; i < want && ok; i++) ok = Math.abs(b * S[j][i]) <= tol;
      if (ok) {
        converged = true;
        break;
      }
    }
    beta.push(b);
    q = Float64Array.from(w, (v) => v / b);
  }
  if (!converged) return null;

  const { eigenvalues: theta, eigenvectors: S } = tridiagRitz(alpha, beta.slice(0, alpha.length - 1));
  const out = [];
  for (let i = 0; i < Math.min(want, theta.length); i++) {
    const y = new Float64Array(n);
    for (let j = 0; j < Q.length; j++) axpy(S[j][i], Q[j], y);
    const nrm = Math.sqrt(dot(y, y));
    for (let r = 0; r < n; r++) y[r] /= nrm;
    out.push({ value: theta[i], vector: y });
  }
  return out;
}

/**
 * The m smallest eigenpairs of symmetric L (ascending). `nullVectors` are known exact eigenvectors
 * with eigenvalue 0 (one per connected component); they are locked so Lanczos never has to find
 * a repeated zero. A verification run in the remaining complement catches any other repeated
 * eigenvalue a single Krylov sequence would miss; if that keeps happening, fall back to the dense solver.
 */
export function smallestEigenpairs(L, m, nullVectors = [], seed = 42) {
  const n = L.length;
  const want = Math.min(m, n);
  const denseResult = () => {
    const { eigenvalues, eigenvectors } = eighSymmetric(L);
    return { eigenvalues: eigenvalues.slice(0, want), eigenvectors: eigenvectors.map((row) => row.slice(0, want)) };
  };
  if (n <= DENSE_MAX_N) return denseResult();

  const matvec = (x, y) => {
    for (let i = 0; i < n; i++) {
      const row = L[i];
      let s = 0;
      for (let j = 0; j < n; j++) s += row[j] * x[j];
      y[i] = s;
    }
  };
  let anorm = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += Math.abs(L[i][j]);
    anorm = Math.max(anorm, s);
  }
  const tol = 1e-9 * Math.max(1, anorm);
  const rng = createRng((seed ^ 0x9e3779b9) >>> 0);

  const tmp = new Float64Array(n);
  let pairs = nullVectors.slice(0, want).map((v) => {
    matvec(v, tmp);
    return { value: Math.max(0, dot(v, tmp)), vector: v };
  });
  const byValue = (a, b) => a.value - b.value;
  if (pairs.length < want) {
    const found = lanczosSmallest(matvec, n, want - pairs.length, pairs.map((p) => p.vector), rng, tol);
    if (!found) return denseResult();
    pairs = pairs.concat(found).sort(byValue);
  }

  // Verification: the smallest eigenvalue left in the complement must not lie below the m-th found one.
  let verified = pairs.length >= n;
  for (let round = 0; round < MAX_VERIFY_ROUNDS && !verified; round++) {
    const top = pairs[pairs.length - 1].value;
    const extra = lanczosSmallest(matvec, n, 1, pairs.map((p) => p.vector), rng, tol);
    if (!extra) return denseResult();
    const missed = extra.filter((p) => p.value < top - 10 * tol);
    if (missed.length === 0) {
      verified = true;
    } else {
      pairs = pairs.concat(missed).sort(byValue).slice(0, want);
    }
  }
  if (!verified || pairs.length < want) return denseResult();

  return {
    eigenvalues: pairs.map((p) => (Math.abs(p.value) < 1e-14 ? 0 : p.value)),
    eigenvectors: Array.from({ length: n }, (_, row) => pairs.map((p) => p.vector[row])),
  };
}

/** Component id per vertex (edges are entries > eps) and the number of components. */
export function componentLabels(W, eps = 1e-9) {
  const n = W.length;
  const labels = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let count = 0;
  for (let start = 0; start < n; start++) {
    if (labels[start] >= 0) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    labels[start] = count;
    while (head < tail) {
      const u = queue[head++];
      const row = W[u];
      for (let v = 0; v < n; v++) {
        if (labels[v] < 0 && row[v] > eps) {
          labels[v] = count;
          queue[tail++] = v;
        }
      }
    }
    count++;
  }
  return { labels, count };
}

/** Exact null vectors of L (unnormalized: 1_C) or L_sym (D^{1/2} 1_C), one per exactly-disconnected component. */
function laplacianNullVectors(W, kind) {
  const n = W.length;
  const { labels, count } = componentLabels(W, 0);
  const d = kind === 'sym' ? rowDegrees(W) : null;
  const vecs = Array.from({ length: count }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) vecs[labels[i]][i] = d ? Math.sqrt(d[i]) : 1;
  for (const v of vecs) {
    const nrm = Math.sqrt(dot(v, v));
    for (let i = 0; i < n; i++) v[i] /= nrm;
  }
  return vecs;
}

function bottomEigs(W, kind, k) {
  const L = laplacian(W, kind);
  return smallestEigenpairs(L, Math.max(k, SPECTRUM_SIZE), laplacianNullVectors(W, kind));
}

export function spectralEmbedding(W, k, variant = 'njw') {
  const n = W.length;
  if (!Number.isInteger(k) || k < 1 || k > n) {
    throw new Error(`Invalid k=${k}: must be an integer in [1, ${n}].`);
  }

  if (variant === 'unnormalized') {
    const { eigenvalues, eigenvectors } = bottomEigs(W, 'unnormalized', k);
    const U = eigenvectors.map((row) => row.slice(0, k));
    const T = U.map((row) => row.slice());
    return { U, T, eigenvalues };
  }

  if (variant === 'njw') {
    const { eigenvalues, eigenvectors } = bottomEigs(W, 'sym', k);
    const U = eigenvectors.map((row) => row.slice(0, k));
    const T = U.map((row) => {
      const norm = Math.hypot(...row);
      return norm > EPS_ZERO ? row.map((v) => v / norm) : row.map((_, idx) => (idx === 0 ? 1 : 0));
    });
    return { U, T, eigenvalues };
  }

  if (variant === 'shi_malik') {
    const d = rowDegrees(W);
    const { eigenvalues, eigenvectors } = bottomEigs(W, 'sym', k);
    const U = eigenvectors.map((row, i) => {
      const invSqrtD = 1 / Math.sqrt(d[i]);
      return row.slice(0, k).map((v) => v * invSqrtD);
    });
    // Normalize columns for numerical conditioning (preserves L u = lambda D u)
    for (let col = 0; col < k; col++) {
      let normSq = 0;
      for (let i = 0; i < n; i++) normSq += U[i][col] * U[i][col];
      const norm = Math.sqrt(normSq);
      if (norm > EPS_ZERO) {
        for (let i = 0; i < n; i++) U[i][col] /= norm;
      }
    }
    const T = U.map((row) => row.slice());
    return { U, T, eigenvalues };
  }

  throw new Error(`Unsupported spectral variant: ${variant}`);
}

export function eigengapK(eigenvalues, kMax = 10) {
  const limit = Math.min(kMax, eigenvalues.length - 1);
  if (limit < 1) return 1;
  let bestIdx = 0;
  let bestGap = -Infinity;
  for (let i = 0; i < limit; i++) {
    const gap = eigenvalues[i + 1] - eigenvalues[i];
    if (gap > bestGap) {
      bestGap = gap;
      bestIdx = i;
    }
  }
  return bestIdx + 1;
}

export function countConnectedComponents(W, eps = 1e-9) {
  return componentLabels(W, eps).count;
}

function runSingleKMeans(X, k, rng) {
  const n = X.length;
  const dim = X[0].length;
  const centroids = [];

  // K-means++ initialization
  const firstIdx = Math.floor(rng() * n);
  centroids.push(X[firstIdx].slice());

  const minDists = new Float64Array(n).fill(Infinity);
  for (let c = 1; c < k; c++) {
    const prev = centroids[c - 1];
    let total = 0;
    for (let i = 0; i < n; i++) {
      const dist = sqDist(X[i], prev);
      if (dist < minDists[i]) minDists[i] = dist;
      total += minDists[i];
    }
    let nextIdx = Math.floor(rng() * n);
    if (total > 0) {
      let r = rng() * total;
      for (let i = 0; i < n; i++) {
        r -= minDists[i];
        if (r <= 0) {
          nextIdx = i;
          break;
        }
      }
    }
    centroids.push(X[nextIdx].slice());
  }

  const labels = new Array(n).fill(0);
  let inertia = Infinity;

  for (let iter = 0; iter < MAX_KMEANS_ITER; iter++) {
    const counts = new Int32Array(k);
    const sums = Array.from({ length: k }, () => new Float64Array(dim));
    const pointDists = new Float64Array(n);
    inertia = 0;

    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = sqDist(X[i], centroids[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      labels[i] = bestC;
      pointDists[i] = bestD;
      inertia += bestD;
      counts[bestC]++;
      for (let d = 0; d < dim; d++) sums[bestC][d] += X[i][d];
    }

    let maxShift = 0;
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        let farIdx = 0;
        let farDist = -1;
        for (let i = 0; i < n; i++) {
          if (pointDists[i] > farDist) {
            farDist = pointDists[i];
            farIdx = i;
          }
        }
        centroids[c] = X[farIdx].slice();
        maxShift = Infinity;
      } else {
        const nextCentroid = new Array(dim);
        for (let d = 0; d < dim; d++) nextCentroid[d] = sums[c][d] / counts[c];
        const shift = sqDist(centroids[c], nextCentroid);
        if (shift > maxShift) maxShift = shift;
        centroids[c] = nextCentroid;
      }
    }
    if (maxShift < 1e-14) break;
  }

  return { labels, centroids, inertia };
}

export function kMeansPlusPlus(X, k, nInit = 10, seed = 42) {
  if (!Array.isArray(X) || X.length === 0) {
    throw new Error('X must be a non-empty array.');
  }
  if (!Number.isFinite(k) || k < 1) {
    throw new Error('Invalid k: must be a finite number >= 1.');
  }
  if (!Number.isFinite(nInit) || nInit < 1) {
    throw new Error('Invalid nInit: must be a finite number >= 1.');
  }
  const nClusters = Math.min(Math.max(1, Math.floor(k)), X.length);
  const rng = createRng(seed);
  let best = null;
  for (let run = 0; run < nInit; run++) {
    const candidate = runSingleKMeans(X, nClusters, rng);
    if (!best || candidate.inertia < best.inertia) {
      best = candidate;
    }
  }
  return best;
}

export function spectralCluster(X, options = {}) {
  const {
    nClusters = 2,
    variant = 'njw',
    affinity = 'rbf',
    sigma = 0.14,
    nNeighbors = 10,
    seed = 42,
  } = options;

  const W = affinity === 'knn' ? knnAffinity(X, nNeighbors) : gaussianAffinity(X, sigma);
  const components = countConnectedComponents(W);
  const { U, T, eigenvalues } = spectralEmbedding(W, nClusters, variant);
  const target = variant === 'njw' ? T : U;
  const { labels } = kMeansPlusPlus(target, nClusters, 10, seed);
  const khat = eigengapK(eigenvalues, 10);

  return { labels, W, U, T, eigenvalues, khat, components };
}

export function adjustedRandIndex(labelsA, labelsB) {
  const validA = [];
  const validB = [];
  const len = Math.min(labelsA.length, labelsB.length);
  for (let i = 0; i < len; i++) {
    if (labelsA[i] >= 0 && labelsB[i] >= 0) {
      validA.push(labelsA[i]);
      validB.push(labelsB[i]);
    }
  }
  const n = validA.length;
  if (n < 2) return null;

  const mapA = new Map();
  const mapB = new Map();
  for (let i = 0; i < n; i++) {
    if (!mapA.has(validA[i])) mapA.set(validA[i], mapA.size);
    if (!mapB.has(validB[i])) mapB.set(validB[i], mapB.size);
  }

  const rows = mapA.size;
  const cols = mapB.size;
  const table = Array.from({ length: rows }, () => new Int32Array(cols));
  for (let i = 0; i < n; i++) {
    table[mapA.get(validA[i])][mapB.get(validB[i])]++;
  }

  const c2 = (x) => (x * (x - 1)) / 2;
  let sij = 0;
  let sa = 0;
  const colSums = new Int32Array(cols);
  for (let r = 0; r < rows; r++) {
    let rowSum = 0;
    for (let c = 0; c < cols; c++) {
      const v = table[r][c];
      sij += c2(v);
      rowSum += v;
      colSums[c] += v;
    }
    sa += c2(rowSum);
  }
  let sb = 0;
  for (let c = 0; c < cols; c++) sb += c2(colSums[c]);

  const totalPairs = c2(n);
  const expected = (sa * sb) / totalPairs;
  const denom = 0.5 * (sa + sb) - expected;
  if (Math.abs(denom) < EPS_ZERO) {
    return Math.abs(sij - expected) < EPS_ZERO ? 1.0 : 0.0;
  }
  return (sij - expected) / denom;
}
