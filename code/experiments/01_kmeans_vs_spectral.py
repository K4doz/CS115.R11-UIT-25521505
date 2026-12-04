"""Hình 1 của báo cáo: K-means thất bại, Spectral Clustering thành công trên make_moons.

Chạy:  python code/experiments/01_kmeans_vs_spectral.py
Ra:    report/figures/kmeans_vs_spectral.png
"""
import matplotlib.pyplot as plt
from sklearn.cluster import KMeans
from sklearn.metrics import adjusted_rand_score

from _common import FIGURES, SEED, datasets
from spectral import SpectralClustering

X, y, k = datasets()["Moons"]
labels = {
    "K-means": KMeans(k, n_init=10, random_state=SEED).fit_predict(X),
    "Spectral Clustering (NJW)": SpectralClustering(k, affinity="knn", n_neighbors=10).fit_predict(X),
}

fig, axes = plt.subplots(1, 2, figsize=(10, 4))
for ax, (name, lab) in zip(axes, labels.items()):
    ax.scatter(X[:, 0], X[:, 1], c=lab, cmap="coolwarm", s=12)
    ax.set_title(f"{name}  (ARI = {adjusted_rand_score(y, lab):.2f})")
    ax.set_xticks([]); ax.set_yticks([])
fig.tight_layout()
out = FIGURES / "kmeans_vs_spectral.png"
fig.savefig(out, dpi=200)
print(f"Đã lưu {out}")
