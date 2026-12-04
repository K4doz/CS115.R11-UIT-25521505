"""E5 (Hình fig:eigengap, Bảng tab:eigengap): phổ của L_sym và số cụm k chọn bằng eigengap heuristic.

Kiểm chứng Mệnh đề prop:components-norm: cụm tách rời -> đúng k trị riêng bằng 0, sau đó là một khoảng trống.
Đồ thị k-NN (10 láng giềng) giống Bảng tab:ari. Tìm k trong {1, ..., K_MAX}.
Chạy:  python code/experiments/02_eigengap.py
Ra:    report/figures/eigengap.png  (phổ ở seed 42)
       code/results/eigengap.csv     (k chọn được ở từng seed)
"""
import csv

import matplotlib.pyplot as plt
import numpy as np

from _common import FIGURES, RESULTS, SEED, SEEDS, datasets, tr
from spectral import eigengap_k, knn_affinity, laplacian

K_MAX = 15

rows, spectra = [], {}
for seed in SEEDS:
    for name, (X, _, k) in datasets(seed).items():
        vals = np.linalg.eigvalsh(laplacian(knn_affinity(X, 10), "sym"))
        k_hat = eigengap_k(vals, K_MAX)
        rows.append(dict(dataset=name, seed=seed, k_true=k, k_hat=k_hat))
        if seed == SEED:
            spectra[name] = (vals[: K_MAX + 1], k, k_hat)

out_csv = RESULTS / "eigengap.csv"
with open(out_csv, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=rows[0].keys())
    w.writeheader()
    w.writerows(rows)
print(f"Đã lưu {out_csv}")

plt.rcParams["font.size"] = 11
fig, axes = plt.subplots(2, 4, figsize=(14, 6.5))
x = np.arange(1, K_MAX + 2)
for ax, (name, (vals, k, k_hat)) in zip(axes.ravel(), spectra.items()):
    ax.plot(x, vals, "o-", ms=4)
    if k_hat == k:
        ax.axvline(k + 0.5, color="red", ls="--", label=tr(f"k thật = eigengap = {k}", f"true k = eigengap = {k}"))
    else:
        ax.axvline(k + 0.5, color="red", ls="--", label=tr(f"k thật = {k}", f"true k = {k}"))
        ax.axvline(k_hat + 0.5, color="green", ls=":", lw=2, label=f"eigengap: k = {k_hat}")
    ax.set_title(name)
    ax.set_xlabel("i")
    ax.set_ylabel(r"$\lambda_i$")
    ax.legend(fontsize=9, loc="upper left")
fig.tight_layout()
out_fig = FIGURES / "eigengap.png"
fig.savefig(out_fig, dpi=200)
print(f"Đã lưu {out_fig}")

for name, (_, k, k_hat) in spectra.items():
    ks = [r["k_hat"] for r in rows if r["dataset"] == name]
    print(f"{name:8s} k thật = {k:2d}  k_hat(seed {SEED}) = {k_hat:2d}  đúng {sum(kk == k for kk in ks)}/{len(ks)} seed  {ks}")
