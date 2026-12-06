"""Dữ liệu cho slide thuyết trình (slides/): toạ độ các "cảnh" của canvas hạt và số liệu cho biểu đồ.

Mọi cảnh Moons dùng chung 500 điểm Moons của thực nghiệm (seed 42), cùng thứ tự chỉ số, để JS chỉ việc nội suy giữa các cảnh:
  moons : toạ độ gốc;   U : hàng của U (L_sym, Gaussian σ = 0.2);   T : U sau chuẩn hoá hàng (NJW).
Mỗi cảnh được đưa về hình vuông [0, 1]^2 giữ tỉ lệ; "origin" là vị trí gốc toạ độ sau khi đưa về.
Chạy:  python code/experiments/07_slide_scenes.py
Ra:    slides/slides/spectral-clustering{,-en}/assets/scenes.json 
Các hình minh hoạ bộ dữ liệu (slide Dữ liệu, Blobs, Circles theo σ) vẽ SLIDE_N = 1000 điểm cho dày, dễ nhìn khi chiếu.
"""
import csv
import json

import numpy as np
from scipy.linalg import eigh, eigvalsh
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import adjusted_rand_score

from _common import RESULTS, ROOT, SEED, datasets
from spectral import SpectralClustering, gaussian_affinity, knn_affinity, laplacian, spectral_embedding

DECKS = [ROOT / "slides" / "slides" / d / "assets" for d in ("spectral-clustering", "spectral-clustering-en")]
SLIDE_N = 1000
data = datasets(n=SLIDE_N)   # điểm để vẽ
exp = datasets()              # đúng dữ liệu thực nghiệm (n = 500): phổ và nhãn n trên slide lấy từ đây
X, y, k = exp["Moons"]


def fit_square(P, include_origin=False):
    """Đưa tập điểm về [0, 1]^2 giữ tỉ lệ (căn giữa); trả về (điểm, vị trí gốc toạ độ)."""
    pts = np.vstack([P, [[0.0, 0.0]]]) if include_origin else P
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    span = (hi - lo).max()
    shift = (span - (hi - lo)) / 2
    f = lambda Q: ((Q - lo + shift) / span) * np.array([1, -1]) + np.array([0, 1])  # trục y hướng lên
    return f(P), f(np.zeros((1, 2)))[0]


r3 = lambda a: np.round(np.asarray(a, dtype=float), 3).tolist()

km = KMeans(k, n_init=10, random_state=SEED).fit_predict(X)
njw = SpectralClustering(k, "njw", affinity="knn", n_neighbors=10).fit_predict(X)
# đồng bộ tên nhãn với y để màu khớp giữa các cảnh
if (njw != y).mean() > 0.5:
    njw = 1 - njw
if (km != y).mean() > 0.5:
    km = 1 - km

Wk = knn_affinity(X, 10)
edges = np.argwhere(np.triu(Wk) > 0)

Wg = gaussian_affinity(X, 0.2)
U = eigh(laplacian(Wg, "sym"))[1][:, :k]
U *= np.sign(U[:, 0].sum())                      # cố định dấu để hình ổn định giữa các lần chạy
T = U / np.linalg.norm(U, axis=1, keepdims=True)
H = spectral_embedding(Wg, k, "shi_malik")[0]
H *= np.sign(H[:, 1] @ (2 * y - 1))               # cụm y = 1 nằm phía trên, giống U

moons, _ = fit_square(X)
h_pts, h_org = fit_square(H, include_origin=True)
u_pts, u_org = fit_square(U, include_origin=True)
t_pts, t_org = fit_square(np.vstack([T, [[1, 1], [-1, -1]]]), include_origin=True)  # khung [-1,1]^2
t_pts = t_pts[:-2]


def spectrum(name, m=12):
    Xd = exp[name][0]
    return r3(eigvalsh(laplacian(knn_affinity(Xd, 10), "sym"))[:m])


with open(RESULTS / "sensitivity.csv", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))


def curve(ds, graph, variant):
    sel = [r for r in rows if r["dataset"] == ds and r["graph"] == graph and r["variant"] == variant]
    params = sorted({float(r["param"]) for r in sel})
    ys = r3([np.mean([float(r["ARI"]) for r in sel if float(r["param"]) == p]) for p in params])
    return {"x": params, "y": [None if np.isnan(v) else v for v in ys]}  # NaN: đồ thị có đỉnh cô lập


with open(RESULTS / "eigengap.csv", encoding="utf-8") as f:
    eg = list(csv.DictReader(f))
eigengap = {d: {"k": int(next(r["k_true"] for r in eg if r["dataset"] == d)),
                "khat42": int(next(r["k_hat"] for r in eg if r["dataset"] == d and r["seed"] == str(SEED))),
                "ok": sum(r["k_hat"] == r["k_true"] for r in eg if r["dataset"] == d),
                "runs": sum(r["dataset"] == d for r in eg)}
            for d in dict.fromkeys(r["dataset"] for r in eg)}

with open(RESULTS / "compare_summary.csv", encoding="utf-8") as f:
    summary = {(r["dataset"], r["method"]): r for r in csv.DictReader(f)}

def shape(Xd):
    """2 chiều để vẽ: dữ liệu giả lập giữ nguyên, dữ liệu thật chiếu PCA."""
    P = Xd if Xd.shape[1] == 2 else PCA(2, random_state=SEED).fit_transform(Xd)
    return r3(fit_square(P)[0])


ds = {name: {"xy": shape(Xd), "y": yd.tolist(), "k": kd, "n": len(exp[name][0]), "d": Xd.shape[1]}
      for name, (Xd, yd, kd) in data.items()}

with open(RESULTS / "compare.csv", encoding="utf-8") as f:
    cmp_rows = [r for r in csv.DictReader(f) if r["method"] == "shi_malik"]
verify = {d: [sum(float(r["ARI_vs_sklearn"]) == 1.0 for r in cmp_rows if r["dataset"] == d),
              sum(r["dataset"] == d for r in cmp_rows)] for d in data}

# Circles với NJW + đồ thị Gaussian ở vài σ: minh hoạ "tham số chọn tay"
Xc, yc, kc = data["Circles"]
circ = {"xy": r3(fit_square(Xc)[0]), "y": yc.tolist(), "runs": []}
for sigma in (0.02, 0.08, 0.32):
    lab = SpectralClustering(kc, "njw", affinity="rbf", sigma=sigma).fit_predict(Xc)
    if (lab != yc).mean() > 0.5:
        lab = 1 - lab
    circ["runs"].append({"sigma": sigma, "labels": lab.tolist(), "ari": round(adjusted_rand_score(yc, lab), 2)})

out = {
    "ds": ds, "verify": verify, "circ": circ,
    "n": len(X),
    "moons": r3(moons), "U": r3(u_pts), "Uorigin": r3(u_org), "T": r3(t_pts), "Torigin": r3(t_org), "H": r3(h_pts), "Horigin": r3(h_org),
    "y": y.tolist(), "km": km.tolist(), "njw": njw.tolist(), "edges": edges.tolist(),
    "ari": {"km": round(adjusted_rand_score(y, km), 2), "njw": round(adjusted_rand_score(y, njw), 2)},
    "spectrum": {"Blobs": spectrum("Blobs"), "Moons": spectrum("Moons")},
    "sens": {"rbf": curve("Circles", "rbf", "njw"), "knn": curve("Circles", "knn", "njw"),
             "varied": {v: curve("Varied", "rbf", v) for v in ("unnormalized", "shi_malik", "njw")}},
    "eigengap": eigengap,
    "table": {f"{d}|{m}": round(float(summary[(d, m)]["ARI_mean"]), 3) for d, m in summary},
    "time": {f"{d}|{m}": float(summary[(d, m)]["time_s_min"]) for d, m in summary if d in ("Moons", "Digits")},
}
for d in DECKS:
    d.mkdir(parents=True, exist_ok=True)
    (d / "scenes.json").write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
print(f"n = {len(X)}, ARI K-means = {out['ari']['km']}, NJW = {out['ari']['njw']}, {len(edges)} cạnh, "
      f"{100 * 2 * len(edges) / len(X) ** 2:.1f}% ô khác 0; circ ARI = {[r['ari'] for r in circ['runs']]}; đã lưu {DECKS}")
