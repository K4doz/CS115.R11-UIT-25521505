<p align="center">
  <img src="https://i.imgur.com/WmMnSRt.png" alt="VNUHCM - UIT">
</p>

<h1 align="center">CS115.R11 - Toán cho Khoa học Máy tính</h1>

<p align="center">
  <b>Tiếng Việt</b> | <a href="README.en.md">English</a>
</p>

## Thông tin môn học

- **Tên môn học**: Toán cho Khoa học Máy tính - Mathematics for Computer Science
- **Mã môn học**: CS115
- **Khoa quản lý**: Khoa học Máy tính
- **Lớp học**: CS115.R11
- **Học kì**: 1
- **Năm học**: 2026 - 2027

## Giảng viên

- TS. **Dương Việt Hằng**

## Đồ án cuối kì

- **Đề tài**: Spectral Clustering
- **Nguồn chính**: U. von Luxburg, *A Tutorial on Spectral Clustering*, Statistics and Computing 17(4), 2007
- **Demo trực tuyến**: https://cs115-final-project-demo.vercel.app
- **Sinh viên thực hiện**:

| STT | MSSV | Họ tên | Github |
|---|---|---|---|
| 1 | 25521505 | Phan Minh Quân | [K4doz](https://github.com/K4doz) |

- Live Demo: [https://cs115-final-project-demo.vercel.app](https://cs115-final-project-demo.vercel.app)
- Presentation Slides: [https://cs115-final-project-slides.vercel.app](https://cs115-final-project-slides.vercel.app)


## Nội dung

```
report/        Báo cáo (LaTeX, tiếng Việt) – bản PDF: report/main.pdf
report_en/     Bản tiếng Anh của báo cáo – report_en/main.pdf
code/
  src/         Cài đặt Spectral Clustering từ đầu (affinity, Laplacian, embedding, NJW)
  experiments/ Mỗi script sinh một hình hoặc bảng của báo cáo
  tests/       Kiểm tra cài đặt bằng các mệnh đề toán học
  results/     Kết quả số (CSV)
demo/          Source code và asset của website demo tinh chỉnh các tham số của Spectral Clustering
slides/        Slide thuyết trình (React, open-slide)
```

## Môi trường thực nghiệm

Mọi kết quả trong báo cáo được chạy trên máy sau:

| | |
|---|---|
| Hệ điều hành | Windows 11 Home 64-bit (10.0.26300) |
| CPU | Intel Core i7-14700HX (20 nhân / 28 luồng) |
| RAM | 16 GB |
| Python | 3.14.7 · NumPy 2.5.3 · SciPy 1.18.1 · scikit-learn 1.9.1 · Matplotlib 3.11.2 |
| LaTeX | MiKTeX 26.5 (XeTeX) + biber |
| Node.js | 24.19.0 (chỉ cho slide) |

Code chỉ dùng thư viện Python đa nền tảng nên chạy được trên Linux và macOS. Thời gian chạy ở script 03 phụ thuộc máy; khi đo, máy cắm sạc và đặt `OMP_NUM_THREADS=8`.

## Chạy code

```bash
pip install -r code/requirements.txt
python -m pytest code/tests -q
python code/experiments/01_kmeans_vs_spectral.py
```

| Script | Thí nghiệm | Kết quả |
|---|---|---|
| 01 | K-means vs NJW trên make_moons | `kmeans_vs_spectral.png` |
| 02 | Phổ và eigengap | `eigengap.png`, `eigengap.csv` |
| 03 | So sánh trên 8 bộ dữ liệu, đối chiếu sklearn | `compare.csv`, `compare_summary.csv` |
| 04 | Global MinCut vs Spectral Clustering | `mincut_vs_spectral.png`, `mincut.csv` |
| 05 | Độ nhạy theo σ và số láng giềng | `sensitivity.png`, `sensitivity.csv` |
| 06 | Các hàng của ma trận vector riêng | `embedding.png` |
| 07 | Dữ liệu cho các cảnh hạt trong slide | `slides/slides/spectral-clustering/assets/scenes.json` |

Các kết quả ngẫu nhiên lặp 10 seed (42..51); hình vẽ dùng seed 42. Đặt `REPORT_LANG=en` để vẽ hình chữ tiếng Anh cho `report_en/`.

## Biên dịch báo cáo

XeLaTeX + biber, font CMU (gói `cm-unicode`, có sẵn trong TeX Live đầy đủ và MiKTeX). Bản tiếng Anh làm y hệt trong thư mục `report_en/`.

**Windows (MiKTeX):**

```powershell
powershell -ExecutionPolicy Bypass -File report/build.ps1
```

**Linux / macOS (TeX Live hoặc MacTeX):** `build.ps1` là script PowerShell nên không chạy được ở đây; dùng `latexmk`, nó tự gọi XeLaTeX và biber đủ số lần:

```bash
cd report
latexmk -xelatex -outdir=build main.tex
cp build/main.pdf main.pdf
```

Trên Ubuntu/Debian cần `texlive-xetex texlive-lang-other texlive-fonts-extra biber latexmk` (hoặc `texlive-full`).

**Hoặc Overleaf:** nén thư mục `report/` thành zip, *New Project → Upload Project*, chọn compiler XeLaTeX.

## Chạy slide

```bash
cd slides
npm install
npm run dev
```

Bản trình chiếu mượt nhất: `npm run build` rồi `npm run preview`, mở `/s/spectral-clustering` (bản tiếng Anh: `/s/spectral-clustering-en`) và bấm Present.

## Assets

- Ảnh Ulrike von Luxburg: machinelearningforscience.de (ĐH Tübingen).
- Font: Be Vietnam Pro, Instrument Serif, JetBrains Mono, Newsreader (SIL Open Font License).
- Font công thức trong slide: Latin Modern Math (GUST Font License).
