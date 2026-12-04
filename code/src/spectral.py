"""Spectral Clustering cài đặt từ đầu bằng NumPy/SciPy.

Mỗi hàm ứng với một công thức trong báo cáo (report/sections/*.tex):
  gaussian_affinity  -> eq:gaussian
  knn_affinity       -> đồ thị k-NN (Mục 2.2)
  laplacian          -> eq:L, eq:Lsym, eq:Lrw
  spectral_embedding -> eq:relaxed (Định lý Rayleigh–Ritz)
  SpectralClustering -> Thuật toán alg:njw và các biến thể ở tab:variants
"""
from __future__ import annotations

import numpy as np
from scipy.linalg import eigh
from scipy.spatial.distance import cdist
from sklearn.cluster import KMeans

VARIANTS = ("unnormalized", "shi_malik", "njw")


def gaussian_affinity(X: np.ndarray, sigma: float) -> np.ndarray:
    """w_ij = exp(-||x_i - x_j||^2 / (2 sigma^2)), w_ii = 0."""
    sq_dist = cdist(X, X, "sqeuclidean")
    W = np.exp(-sq_dist / (2.0 * sigma**2))
    np.fill_diagonal(W, 0.0)
    return W


def knn_affinity(X: np.ndarray, n_neighbors: int) -> np.ndarray:
    """Đồ thị k-NN đối xứng (nối i, j nếu một điểm là láng giềng của điểm kia)."""
    dist = cdist(X, X)
    np.fill_diagonal(dist, np.inf)
    idx = np.argsort(dist, axis=1)[:, :n_neighbors]
    W = np.zeros_like(dist)
    rows = np.repeat(np.arange(X.shape[0]), n_neighbors)
    W[rows, idx.ravel()] = 1.0
    return np.maximum(W, W.T)


def laplacian(W: np.ndarray, kind: str = "unnormalized") -> np.ndarray:
    """Trả về L = D - W, L_sym = I - D^{-1/2} W D^{-1/2}, hoặc L_rw = I - D^{-1} W."""
    d = W.sum(axis=1)
    if np.any(d <= 0):
        raise ValueError("Đồ thị có đỉnh cô lập (bậc 0); hãy tăng sigma hoặc n_neighbors.")
    L = np.diag(d) - W
    if kind == "unnormalized":
        return L
    if kind == "sym":
        d_inv_sqrt = 1.0 / np.sqrt(d)
        return d_inv_sqrt[:, None] * L * d_inv_sqrt[None, :]
    if kind == "rw":
        return L / d[:, None]
    raise ValueError(f"kind phải là 'unnormalized', 'sym' hoặc 'rw', nhận được {kind!r}")


def spectral_embedding(W: np.ndarray, k: int, variant: str = "njw"):
    """Trả về (U, eigenvalues): k vector riêng ứng với k trị riêng nhỏ nhất.

    - unnormalized: trị riêng của L.
    - shi_malik:    L_rw u = λ u  <=>  L u = λ D u (bài toán trị riêng suy rộng, đối xứng).
    - njw:          trị riêng của L_sym, sau đó chuẩn hoá từng hàng về độ dài 1.
    """
    if variant == "unnormalized":
        vals, vecs = eigh(laplacian(W, "unnormalized"))
    elif variant == "shi_malik":
        vals, vecs = eigh(laplacian(W, "unnormalized"), np.diag(W.sum(axis=1)))
    elif variant == "njw":
        vals, vecs = eigh(laplacian(W, "sym"))
    else:
        raise ValueError(f"variant phải thuộc {VARIANTS}, nhận được {variant!r}")

    U = vecs[:, :k]
    if variant == "njw":
        U = U / np.linalg.norm(U, axis=1, keepdims=True)
    return U, vals


def eigengap_k(eigenvalues: np.ndarray, k_max: int = 10) -> int:
    """Eigengap heuristic: k = argmax_{1<=k<=k_max} (λ_{k+1} - λ_k), trị riêng sắp tăng dần."""
    gaps = np.diff(eigenvalues[: k_max + 1])  # gaps[i] = λ_{i+2} - λ_{i+1}
    return int(np.argmax(gaps)) + 1


class SpectralClustering:
    """API giống sklearn: SpectralClustering(k).fit_predict(X)."""

    def __init__(self, n_clusters: int, variant: str = "njw", affinity: str = "rbf",
                 sigma: float = 1.0, n_neighbors: int = 10, random_state: int = 42):
        self.n_clusters = n_clusters
        self.variant = variant
        self.affinity = affinity
        self.sigma = sigma
        self.n_neighbors = n_neighbors
        self.random_state = random_state

    def fit(self, X: np.ndarray) -> "SpectralClustering":
        if self.affinity == "rbf":
            W = gaussian_affinity(X, self.sigma)
        elif self.affinity == "knn":
            W = knn_affinity(X, self.n_neighbors)
        else:
            raise ValueError("affinity phải là 'rbf' hoặc 'knn'")
        self.affinity_matrix_ = W
        self.embedding_, self.eigenvalues_ = spectral_embedding(W, self.n_clusters, self.variant)
        km = KMeans(self.n_clusters, n_init=10, random_state=self.random_state)
        self.labels_ = km.fit_predict(self.embedding_)
        return self

    def fit_predict(self, X: np.ndarray) -> np.ndarray:
        return self.fit(X).labels_
