"""E3 + E4 (Hình fig:sensitivity): ARI của 3 biến thể spectral theo tham số đồ thị.

Hàng trên: đồ thị Gaussian đầy đủ (eq:gaussian), ARI theo σ.
Hàng dưới: đồ thị k-NN, ARI theo số láng giềng.
Đường ngang nét đứt: K-means (không dùng đồ thị). Trung bình ± độ lệch chuẩn trên 5 seed (42..46).
Chạy:  python code/experiments/05_sensitivity.py
Ra:    code/results/sensitivity.csv, report/figures/sensitivity.png
"""
import csv

import matplotlib.pyplot as plt
import numpy as np
from sklearn.cluster import KMeans
from sklearn.metrics import adjusted_rand_score

from _common import FIGURES, RESULTS, SEEDS, datasets, tr
from spectral import VARIANTS, SpectralClustering

DATASETS = ("Moons", "Circles", "Varied")
SIGMAS = [float(s) for s in np.round(np.geomspace(0.02, 2, 11), 4)]
NEIGHBORS = (3, 5, 7, 10, 15, 20, 30, 50)
GRAPHS = {"rbf": ("sigma", SIGMAS), "knn": ("n_neighbors", NEIGHBORS)}
LABELS = {"unnormalized": r"Unnormalized ($L$)", "shi_malik": r"Shi–Malik ($L_{\mathrm{rw}}$)",
          "njw": r"NJW ($L_{\mathrm{sym}}$)"}

rows = []
for seed in list(SEEDS)[:5]:
    data = datasets(seed)
    for name in DATASETS:
        X, y, k = data[name]
        km = KMeans(k, n_init=10, random_state=seed).fit_predict(X)
        rows.append(dict(dataset=name, graph="none", param="", variant="K-means", seed=seed,
                         ARI=round(adjusted_rand_score(y, km), 4)))
        for graph, (pname, values) in GRAPHS.items():
            for p in values:
                for v in VARIANTS:
                    model = SpectralClustering(k, variant=v, affinity=graph, random_state=seed, **{pname: p})
                    try:
                        ari = round(adjusted_rand_score(y, model.fit_predict(X)), 4)
                    except (ValueError, np.linalg.LinAlgError):  # đỉnh bậc 0, hoặc D suy biến về mặt số học
                        ari = float("nan")
                    rows.append(dict(dataset=name, graph=graph, param=p, variant=v, seed=seed, ARI=ari))
    print(f"xong seed {seed}")

out_csv = RESULTS / "sensitivity.csv"
with open(out_csv, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=rows[0].keys())
    w.writeheader()
    w.writerows(rows)
print(f"Đã lưu {out_csv}")


def ari_matrix(name, graph, values, v):
    """Mảng (số giá trị tham số, số seed) các ARI."""
    return np.array([[r["ARI"] for r in rows if r["dataset"] == name and r["graph"] == graph
                      and r["param"] == p and r["variant"] == v] for p in values])


plt.rcParams["font.size"] = 12
fig, axes = plt.subplots(2, len(DATASETS), figsize=(15, 8), sharey=True)
for col, name in enumerate(DATASETS):
    km = np.mean([r["ARI"] for r in rows if r["dataset"] == name and r["variant"] == "K-means"])
    for row, (graph, (pname, values)) in enumerate(GRAPHS.items()):
        ax = axes[row, col]
        for v in VARIANTS:
            A = ari_matrix(name, graph, values, v)
            mean, std = np.nanmean(A, axis=1), np.nanstd(A, axis=1)
            ax.plot(values, mean, "o-", ms=4, label=LABELS[v])
            ax.fill_between(values, mean - std, mean + std, alpha=0.15)
            print(f"{name:8s} {graph:4s} {v:13s} " + " ".join(f"{m:5.2f}" for m in mean))
        ax.axhline(km, color="gray", ls="--", label="K-means")
        ax.set_xscale("log")
        if graph == "knn":
            ax.set_xticks(NEIGHBORS)
            ax.set_xticklabels([str(n) for n in NEIGHBORS])
            ax.minorticks_off()
        ax.set_xlabel(tr(r"$\sigma$ (đồ thị Gaussian)", r"$\sigma$ (Gaussian graph)") if graph == "rbf"
                      else tr("số láng giềng (đồ thị k-NN)", "number of neighbors (k-NN graph)"))
        ax.set_title(name)
        ax.set_ylim(-0.1, 1.08)
        if col == 0:
            ax.set_ylabel("ARI")
    print(f"{name:8s} K-means ARI trung bình = {km:.3f}")
handles, labels = axes[0, 0].get_legend_handles_labels()
fig.legend(handles, labels, loc="upper center", ncol=4, fontsize=12, frameon=False)
fig.tight_layout(rect=(0, 0, 1, 0.95))
out_fig = FIGURES / "sensitivity.png"
fig.savefig(out_fig, dpi=200)
print(f"Đã lưu {out_fig}")
