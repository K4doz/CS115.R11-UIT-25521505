"""E7 (Hình fig:embedding): các hàng của ma trận vector riêng (k = 2) trên Moons, seed 42.

Minh hoạ Mục sec:row-normalize (vì sao NJW chuẩn hoá hàng):
  trái : hàng của U, vector riêng của L_sym. Mỗi cụm nằm dọc một tia, điểm có bậc nhỏ nằm gần gốc;
  giữa : hàng của T = U chuẩn hoá về độ dài 1 (NJW). Mỗi cụm co lại thành một cung ngắn;
  phải : hàng của H, vector riêng của L_rw (Shi–Malik). Hai cụm tách nhau mà không cần chuẩn hoá.
Dùng đồ thị Gaussian (σ = 0.2) vì bậc các đỉnh chênh lệch nhiều hơn đồ thị k-NN nên hiệu ứng thấy rõ.
Chạy:  python code/experiments/06_embedding.py
Ra:    report/figures/embedding.png
"""
import matplotlib.pyplot as plt
import numpy as np
from scipy.linalg import eigh

from _common import FIGURES, datasets, tr
from spectral import gaussian_affinity, laplacian, spectral_embedding

SIGMA = 0.2
X, y, k = datasets()["Moons"]
W = gaussian_affinity(X, SIGMA)
d = W.sum(axis=1)
U = eigh(laplacian(W, "sym"))[1][:, :k]
T = U / np.linalg.norm(U, axis=1, keepdims=True)
assert np.allclose(T, spectral_embedding(W, k, "njw")[0])
H, _ = spectral_embedding(W, k, "shi_malik")

r = np.corrcoef(np.linalg.norm(U, axis=1), np.sqrt(d))[0, 1]
print(f"bậc: min = {d.min():.2f}, max = {d.max():.2f}; tương quan giữa ||u_i|| và sqrt(d_i) = {r:.4f}")

plt.rcParams["font.size"] = 12
fig, axes = plt.subplots(1, 3, figsize=(15, 4.6))
panels = ((tr(r"Hàng của $U$ (vector riêng của $L_{\mathrm{sym}}$)", r"Rows of $U$ (eigenvectors of $L_{\mathrm{sym}}$)"), U),
          (tr(r"Hàng của $T$ (NJW, sau chuẩn hóa hàng)", r"Rows of $T$ (NJW, after row normalization)"), T),
          (tr(r"Hàng của $H$ (Shi–Malik, $L_{\mathrm{rw}}$)", r"Rows of $H$ (Shi–Malik, $L_{\mathrm{rw}}$)"), H))
for ax, (title, M) in zip(axes, panels):
    ax.scatter(M[:, 0], M[:, 1], c=y, cmap="coolwarm", s=10)
    ax.axhline(0, color="gray", lw=0.6)
    ax.axvline(0, color="gray", lw=0.6)
    ax.set_title(title, fontsize=12)
t = np.linspace(0, 2 * np.pi, 400)
axes[1].plot(np.cos(t), np.sin(t), color="lightgray", ls="--", lw=1, zorder=0)
axes[1].set_aspect("equal")
fig.tight_layout()
out = FIGURES / "embedding.png"
fig.savefig(out, dpi=200)
print(f"Đã lưu {out}")
