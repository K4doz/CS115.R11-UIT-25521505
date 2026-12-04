"""E1 + E2 (Bảng tab:ari, tab:nmi, tab:sklearn): K-means và 3 biến thể spectral trên 8 bộ dữ liệu, lặp 10 seed.

Mọi biến thể spectral dùng chung đồ thị k-NN (10 láng giềng).
E1: chạy thêm sklearn.cluster.SpectralClustering trên CÙNG ma trận W (affinity="precomputed")
    và đo ARI giữa nhãn của sklearn với nhãn của từng phương pháp (cột ARI_vs_sklearn).
Thời gian đo cho cả quy trình (kể cả dựng đồ thị); chạy script này một mình để số đo không bị nhiễu.

Chạy:  python code/experiments/03_compare.py
Ra:    code/results/compare.csv          (mỗi dòng một lần chạy: dataset, seed, method, ARI, NMI, ARI_vs_sklearn, time_s)
       code/results/compare_summary.csv  (trung bình và độ lệch chuẩn theo 10 seed)
"""
import csv
import time

import numpy as np
from sklearn.cluster import KMeans
from sklearn.cluster import SpectralClustering as SkSpectral
from sklearn.metrics import adjusted_rand_score, normalized_mutual_info_score

from _common import RESULTS, SEEDS, datasets
from spectral import VARIANTS, SpectralClustering, knn_affinity

N_NEIGHBORS = 10
METRICS = ("ARI", "NMI", "ARI_vs_sklearn", "time_s")

rows = []
for i, seed in enumerate([SEEDS[0], *SEEDS]):
    for name, (X, y, k) in datasets(seed).items():
        methods = {"K-means": lambda: KMeans(k, n_init=10, random_state=seed).fit_predict(X)}
        for v in VARIANTS:
            methods[v] = lambda v=v: SpectralClustering(k, variant=v, affinity="knn", n_neighbors=N_NEIGHBORS,
                                                        random_state=seed).fit_predict(X)
        methods["sklearn"] = lambda: SkSpectral(k, affinity="precomputed", random_state=seed).fit_predict(
            knn_affinity(X, N_NEIGHBORS))
        labels, times = {}, {}
        for method, run in methods.items():
            t0 = time.perf_counter()
            labels[method] = run()
            times[method] = time.perf_counter() - t0
        if i == 0:
            continue
        for method, lab in labels.items():
            rows.append(dict(dataset=name, seed=seed, method=method,
                             ARI=round(adjusted_rand_score(y, lab), 4),
                             NMI=round(normalized_mutual_info_score(y, lab), 4),
                             ARI_vs_sklearn=round(adjusted_rand_score(labels["sklearn"], lab), 4),
                             time_s=round(times[method], 4)))
    print(f"xong seed {seed}")

summary = []
for name in dict.fromkeys(r["dataset"] for r in rows):
    for method in dict.fromkeys(r["method"] for r in rows):
        sel = [r for r in rows if r["dataset"] == name and r["method"] == method]
        s = dict(dataset=name, method=method)
        for col in METRICS:
            vals = np.array([r[col] for r in sel])
            s[f"{col}_mean"], s[f"{col}_std"] = round(vals.mean(), 4), round(vals.std(), 4)
        s["time_s_min"] = round(min(r["time_s"] for r in sel), 4)
        summary.append(s)

for out, table in ((RESULTS / "compare.csv", rows), (RESULTS / "compare_summary.csv", summary)):
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=table[0].keys())
        w.writeheader()
        w.writerows(table)
    print(f"Đã lưu {out}")

for s in summary:
    print(f"{s['dataset']:8s} {s['method']:13s} ARI={s['ARI_mean']:.3f}±{s['ARI_std']:.3f} "
          f"NMI={s['NMI_mean']:.3f}±{s['NMI_std']:.3f} vs_sk={s['ARI_vs_sklearn_mean']:.3f} t={s['time_s_mean']:.3f}s")
