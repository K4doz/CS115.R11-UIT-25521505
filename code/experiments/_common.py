"""Tiện ích dùng chung cho các script thực nghiệm: đường dẫn, seed, bộ dữ liệu."""
import os
from pathlib import Path
import sys

import numpy as np
from sklearn.datasets import load_digits, load_iris, load_wine, make_blobs, make_circles, make_moons
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]          # thư mục Major Project
CODE = ROOT / "code"
# REPORT_LANG=en: vẽ hình chữ tiếng Anh vào report_en/ (bản báo cáo tiếng Anh); mặc định là report/
EN = os.environ.get("REPORT_LANG") == "en"
FIGURES = ROOT / ("report_en" if EN else "report") / "figures"
RESULTS = CODE / "results"
FIGURES.mkdir(parents=True, exist_ok=True)
RESULTS.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(CODE / "src"))

def tr(vi: str, en: str) -> str:
    """Chữ trên hình theo ngôn ngữ báo cáo."""
    return en if EN else vi


SEED = 42
SEEDS = range(SEED, SEED + 10)   # 10 lần lặp (42..51) cho các kết quả có yếu tố ngẫu nhiên
N = 500                          # số điểm của mỗi bộ dữ liệu giả lập
# Tâm cố định cho 3 bộ blobs (lấy theo ví dụ "k-means assumptions" của sklearn) để mọi seed có cùng độ khó
_, _, CENTERS = make_blobs(N, centers=3, random_state=170, return_centers=True)
ANISO = np.array([[0.6, -0.6], [-0.4, 0.8]])        # phép biến đổi tuyến tính kéo dãn blobs


def datasets(seed: int = SEED, n: int = N):
    """Trả về dict tên -> (X, y, k); n là số điểm của các bộ giả lập.

    Dữ liệu giả lập được sinh lại theo seed. Mọi bộ được chuẩn hoá về trung bình 0, phương sai 1,
    riêng Digits chỉ chia cho 16 để đưa giá trị điểm ảnh về [0, 1].
    """
    X_blobs, y_blobs = make_blobs(n, centers=CENTERS, random_state=seed)
    raw = {
        "Blobs": (X_blobs, y_blobs, 3),
        "Varied": (*make_blobs(n, centers=CENTERS, cluster_std=[1.0, 2.5, 0.5], random_state=seed), 3),
        "Aniso": (X_blobs @ ANISO, y_blobs, 3),
        "Moons": (*make_moons(n, noise=0.1, random_state=seed), 2),
        "Circles": (*make_circles(n, noise=0.07, factor=0.5, random_state=seed), 2),
        "Iris": (*load_iris(return_X_y=True), 3),
        "Wine": (*load_wine(return_X_y=True), 3),
    }
    data = {name: (StandardScaler().fit_transform(X), y, k) for name, (X, y, k) in raw.items()}
    X, y = load_digits(return_X_y=True)
    data["Digits"] = (X / 16.0, y, 10)
    return data


np.random.seed(SEED)
