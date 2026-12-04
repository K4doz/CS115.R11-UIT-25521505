# CS115.R11-UIT-25521505

Đồ án cuối kì môn **CS115 – Math for Computer Science**, Trường Đại học Công nghệ Thông tin, ĐHQG-HCM.

**Đề tài: Spectral Clustering** – từ lý thuyết đồ thị và đại số tuyến tính đến bài toán phân cụm.

- Sinh viên: Phan Minh Quân – 25521505
- GVHD: TS. Dương Việt Hằng
- Nguồn chính: U. von Luxburg, *A Tutorial on Spectral Clustering*, Statistics and Computing 17(4), 2007.

## Nội dung

```
report/        Báo cáo (LaTeX, tiếng Việt) – bản PDF: report/main.pdf
report_en/     Bản tiếng Anh của báo cáo – report_en/main.pdf
code/
  src/         Cài đặt Spectral Clustering từ đầu (affinity, Laplacian, embedding, NJW)
  experiments/ Mỗi script sinh một hình hoặc bảng của báo cáo
  tests/       Kiểm tra cài đặt bằng các mệnh đề toán học
  results/     Kết quả số (CSV)
slides_web/    Slide thuyết trình (React, open-slide)
```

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
| 07 | Dữ liệu cho các cảnh hạt trong slide | `slides_web/slides/spectral-clustering/assets/scenes.json` |

Các kết quả ngẫu nhiên lặp 10 seed (42..51); hình vẽ dùng seed 42. Đặt `REPORT_LANG=en` để vẽ hình chữ tiếng Anh cho `report_en/`.

## Biên dịch báo cáo

XeLaTeX + biber. Trên máy có TinyTeX: `powershell -ExecutionPolicy Bypass -File report/build.ps1`. Hoặc nén thư mục `report/` lên Overleaf, chọn compiler XeLaTeX.

## Chạy slide

```bash
cd slides_web
npm install
npm run dev
```

Bản trình chiếu mượt nhất: `npm run build` rồi `npm run preview`, mở `/s/spectral-clustering` và bấm Present.

## Ghi công

- Ảnh Ulrike von Luxburg: machinelearningforscience.de (ĐH Tübingen).
- Font: Be Vietnam Pro, Instrument Serif, JetBrains Mono, Newsreader (SIL Open Font License).
