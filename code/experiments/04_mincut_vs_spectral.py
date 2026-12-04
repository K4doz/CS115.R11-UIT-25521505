"""Chương 4: global MinCut (Stoer–Wagner) thường cắt rời một đỉnh, Spectral (NJW) thì không.

So sánh trên cùng một đồ thị Gaussian đầy đủ dựng từ make_moons, với nhiều mức nhiễu và σ.
Kiểm chứng: MinCut ≤ min_v d_v (cắt rời đỉnh v tốn đúng d_v), và Ncut của một đỉnh lẻ luôn > 1/2.

Chạy:  python code/experiments/04_mincut_vs_spectral.py
Ra:    code/results/mincut.csv
       report/figures/mincut_vs_spectral.png
"""
import csv

import matplotlib.pyplot as plt
import networkx as nx
import numpy as np
from sklearn.cluster import KMeans
from sklearn.datasets import make_moons
from sklearn.metrics import adjusted_rand_score
from sklearn.preprocessing import StandardScaler

from _common import FIGURES, RESULTS, SEED, tr
from spectral import gaussian_affinity, spectral_embedding

N = 300
NOISES = (0.06, 0.12)
SIGMAS = (0.1, 0.2, 0.3)
FIG_CONFIG = (0.12, 0.2)


def cut_stats(W, in_A):
    """cut, |A|, |Ā|, RatioCut, Ncut của phân hoạch (A, Ā), theo đúng (eq:mincut)-(eq:ncut) với k = 2.

    Báo cáo dùng hệ số 1/2: cut(A, Ā) = 1/2 (cut(A,Ā) + cut(Ā,A)) = c,
    RatioCut = 1/2 c (1/|A| + 1/|Ā|),  Ncut = 1/2 c (1/vol(A) + 1/vol(Ā)).
    """
    a, b = in_A, ~in_A
    cut = W[np.ix_(a, b)].sum()
    d = W.sum(1)
    ratiocut = 0.5 * cut * (1 / a.sum() + 1 / b.sum())
    ncut = 0.5 * cut * (1 / d[a].sum() + 1 / d[b].sum())
    return cut, a.sum(), b.sum(), ratiocut, ncut


def mincut_partition(W):
    n = len(W)
    G = nx.Graph()
    iu = np.triu_indices(n, 1)
    G.add_weighted_edges_from((i, j, w) for i, j, w in zip(*iu, W[iu]) if w > 0)
    if not nx.is_connected(G):
        return None
    _, (part, _) = nx.stoer_wagner(G)
    in_A = np.zeros(n, bool)
    in_A[list(part)] = True
    return in_A


rows, fig_data = [], None
for noise in NOISES:
    X, y = make_moons(N, noise=noise, random_state=SEED)
    X = StandardScaler().fit_transform(X)
    for sigma in SIGMAS:
        W = gaussian_affinity(X, sigma)
        np.fill_diagonal(W, 0)
        mc = mincut_partition(W)
        if mc is None:
            print(f"noise={noise} sigma={sigma}: đồ thị không liên thông, bỏ qua")
            continue
        U, _ = spectral_embedding(W, 2, "njw")
        sp = KMeans(2, n_init=10, random_state=SEED).fit_predict(U) == 0
        min_deg = W.sum(1).min()
        
        assert cut_stats(W, mc)[0] <= min_deg + 1e-9
        for method, part in (("MinCut", mc), ("NJW", sp)):
            cut, na, nb, rc, nc = cut_stats(W, part)
            ari = adjusted_rand_score(y, part)
            rows.append(dict(noise=noise, sigma=sigma, min_degree=round(min_deg, 6), method=method,
                             size_A=int(na), size_B=int(nb), cut=round(cut, 6),
                             ratiocut=round(rc, 6), ncut=round(nc, 6), ARI=round(ari, 3)))
            print(f"noise={noise} sigma={sigma} {method:6s} sizes=({na},{nb}) cut={cut:.4f} "
                  f"RatioCut={rc:.5f} Ncut={nc:.4f} ARI={ari:.3f}")
        if (noise, sigma) == FIG_CONFIG:
            fig_data = (X, mc, sp, y)

out_csv = RESULTS / "mincut.csv"
with open(out_csv, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=rows[0].keys())
    w.writeheader()
    w.writerows(rows)
print(f"Đã lưu {out_csv}")

X, mc, sp, y = fig_data
small = mc if mc.sum() < (~mc).sum() else ~mc
fig, axes = plt.subplots(1, 2, figsize=(10, 4))
for ax, (name, part) in zip(axes, (("Global MinCut (Stoer–Wagner)", mc), ("Spectral Clustering (NJW)", sp))):
    ax.scatter(X[:, 0], X[:, 1], c=part, cmap="coolwarm", s=12)
    ax.set_title(f"{name}\n|A| = {part.sum()}, |Ā| = {(~part).sum()},  ARI = {adjusted_rand_score(y, part):.2f}",
                 fontsize=11)
    ax.set_xticks([]); ax.set_yticks([])
axes[0].scatter(X[small, 0], X[small, 1], s=180, facecolors="none", edgecolors="black", linewidths=1.5,
                label=tr("đỉnh bị cắt rời", "isolated vertex"))
axes[0].legend(loc="lower left", fontsize=9)
fig.suptitle(f"make_moons, noise = {FIG_CONFIG[0]}, " + tr("đồ thị Gaussian", "Gaussian graph") + f" σ = {FIG_CONFIG[1]}",
             fontsize=11)
fig.tight_layout()
out_fig = FIGURES / "mincut_vs_spectral.png"
fig.savefig(out_fig, dpi=200)
print(f"Đã lưu {out_fig}")
