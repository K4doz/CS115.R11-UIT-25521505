"""Kiểm tra cài đặt bằng chính các mệnh đề trong báo cáo (Mục 3).

Chạy:  python -m pytest code/tests -q
"""
from pathlib import Path
import sys

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from spectral import eigengap_k, gaussian_affinity, knn_affinity, laplacian, spectral_embedding  # noqa: E402

rng = np.random.default_rng(0)


def test_quadratic_form():
    """eq:quadform: f^T L f = 1/2 Σ w_ij (f_i - f_j)^2."""
    W = gaussian_affinity(rng.normal(size=(30, 2)), sigma=1.0)
    f = rng.normal(size=30)
    lhs = f @ laplacian(W) @ f
    rhs = 0.5 * np.sum(W * (f[:, None] - f[None, :]) ** 2)
    assert np.isclose(lhs, rhs)


@pytest.mark.parametrize("kind", ["unnormalized", "sym"])
def test_psd(kind):
    """Prop prop:L: L và L_sym nửa xác định dương, trị riêng nhỏ nhất bằng 0."""
    W = gaussian_affinity(rng.normal(size=(40, 3)), sigma=1.0)
    vals = np.linalg.eigvalsh(laplacian(W, kind))
    assert vals.min() > -1e-10
    assert np.isclose(vals[0], 0.0, atol=1e-10)


def test_components():
    """Prop prop:components: 3 cụm tách rời -> trị riêng 0 có bội 3."""
    X = np.vstack([rng.normal(c, 0.1, size=(20, 2)) for c in (0, 10, 20)])
    W = knn_affinity(X, 5)
    vals = np.linalg.eigvalsh(laplacian(W))
    assert np.sum(vals < 1e-9) == 3


def test_rw_and_sym_share_spectrum():
    """L_rw và L_sym đồng dạng nên có cùng trị riêng."""
    W = gaussian_affinity(rng.normal(size=(25, 2)), sigma=1.0)
    a = np.sort(np.linalg.eigvals(laplacian(W, "rw")).real)
    b = np.linalg.eigvalsh(laplacian(W, "sym"))
    assert np.allclose(a, b)


def test_njw_rows_unit_norm():
    W = gaussian_affinity(rng.normal(size=(30, 2)), sigma=1.0)
    U, _ = spectral_embedding(W, 3, "njw")
    assert np.allclose(np.linalg.norm(U, axis=1), 1.0)


def test_eigengap_k():
    """λ = (0, 0, 0.01, 1, 1.1): khoảng trống lớn nhất nằm giữa λ_3 và λ_4 -> k = 3."""
    assert eigengap_k(np.array([0.0, 0.0, 0.01, 1.0, 1.1])) == 3
