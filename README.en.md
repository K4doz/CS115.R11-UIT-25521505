<p align="center">
  <img src="https://i.imgur.com/WmMnSRt.png" alt="VNUHCM - UIT">
</p>

<h1 align="center">CS115.R11 - Mathematics for Computer Science</h1>

<p align="center">
  <a href="README.md">Tiếng Việt</a> | <b>English</b>
</p>

## Course Information

- **Course Name**: Mathematics for Computer Science
- **Course Code**: CS115
- **Faculty**: Computer Science
- **Class**: CS115.R11
- **Semester**: 1
- **Academic Year**: 2026 - 2027

## Lecturer

- Dr. **Dương Việt Hằng**

## Final Project

- **Topic**: Spectral Clustering
- **Primary Reference**: U. von Luxburg, *A Tutorial on Spectral Clustering*, Statistics and Computing 17(4), 2007
- **Live Demo**: https://cs115-final-project-demo.vercel.app
- **Presentation Slides**: https://cs115-final-project-slides.vercel.app
- **Student**:

| No. | Student ID | Full Name | GitHub |
|---|---|---|---|
| 1 | 25521505 | Phan Minh Quân | [K4doz](https://github.com/K4doz) |

## Contents

```
report/        Report (LaTeX, Vietnamese) – PDF: report/main.pdf
report_en/     English version of the report – report_en/main.pdf
code/
  src/         Spectral Clustering implementation from scratch (affinity, Laplacian, embedding, NJW)
  experiments/ Each script generates a figure or table for the report
  tests/       Implementation verification using mathematical propositions
  results/     Numerical results (CSV)
demo/          Source code and assets for the interactive web demo to tune Spectral Clustering parameters
slides/        Presentation slides (React, open-slide)
```

## Experimental Environment

All results in the report were run on the following machine:

| | |
|---|---|
| Operating System | Windows 11 Home 64-bit (10.0.26300) |
| CPU | Intel Core i7-14700HX (20 cores / 28 threads) |
| RAM | 16 GB |
| Python | 3.14.7 · NumPy 2.5.3 · SciPy 1.18.1 · scikit-learn 1.9.1 · Matplotlib 3.11.2 |
| LaTeX | MiKTeX 26.5 (XeTeX) + biber |
| Node.js | 24.19.0 (slides only) |

The code uses only cross-platform Python libraries, so it runs on Linux and macOS as well. Runtime for script 03 is hardware-dependent; measurements were taken while plugged in with `OMP_NUM_THREADS=8`.

## Running the Code

```bash
pip install -r code/requirements.txt
python -m pytest code/tests -q
python code/experiments/01_kmeans_vs_spectral.py
```

| Script | Experiment | Output |
|---|---|---|
| 01 | K-means vs NJW on `make_moons` | `kmeans_vs_spectral.png` |
| 02 | Spectrum and eigengap | `eigengap.png`, `eigengap.csv` |
| 03 | Comparison across 8 datasets, benchmarked against sklearn | `compare.csv`, `compare_summary.csv` |
| 04 | Global MinCut vs Spectral Clustering | `mincut_vs_spectral.png`, `mincut.csv` |
| 05 | Sensitivity to σ and number of neighbors | `sensitivity.png`, `sensitivity.csv` |
| 06 | Rows of the eigenvector matrix | `embedding.png` |
| 07 | Data for particle scenes in the slides | `slides/slides/spectral-clustering/assets/scenes.json` |

Randomized experiments are repeated over 10 seeds (42..51); figures use seed 42. Set `REPORT_LANG=en` to generate English-labeled figures for `report_en/`.

## Compiling the Report

Requires XeLaTeX + biber and CMU fonts (the `cm-unicode` package, included in full TeX Live and MiKTeX). Follow the exact same steps in `report_en/` for the English version.

**Windows (MiKTeX):**

```powershell
powershell -ExecutionPolicy Bypass -File report/build.ps1
```

**Linux / macOS (TeX Live or MacTeX):** `build.ps1` is a PowerShell script and cannot run natively here; use `latexmk`, which automatically invokes XeLaTeX and biber as many times as needed:

```bash
cd report
latexmk -xelatex -outdir=build main.tex
cp build/main.pdf main.pdf
```

On Ubuntu/Debian, install `texlive-xetex texlive-lang-other texlive-fonts-extra biber latexmk` (or `texlive-full`).

**Or via Overleaf:** Zip the `report/` directory, select *New Project → Upload Project*, and set the compiler to XeLaTeX.

## Running the Slides

```bash
cd slides
npm install
npm run dev
```

For the smoothest presentation experience, run `npm run build` followed by `npm run preview`, open `/s/spectral-clustering` (English version: `/s/spectral-clustering-en`), and click **Present**.

## Assets

- Photo of Ulrike von Luxburg: machinelearningforscience.de (University of Tübingen).
- Fonts: Be Vietnam Pro, Instrument Serif, JetBrains Mono, Newsreader (SIL Open Font License).
- Math font in slides: Latin Modern Math (GUST Font License).
