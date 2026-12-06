# Spectral Clustering · Interactive Particle Sandbox (`demo/`)

Zero-build static ES-module web demo for **CS115 – Maths for Computer Science**, implementing the exact Spectral Clustering math from `../code/src/spectral.py` purely in client-side JavaScript.

## Run Locally

```powershell
python -m http.server 4173 --directory demo
```

Open `http://127.0.0.1:4173`.

## Run Math Unit Tests

```powershell
node --test demo/tests/math.test.mjs
```

## Deploy to Vercel

- **CLI:** `vercel deploy demo --prod`
- **Git Integration:** Import repository in Vercel Dashboard and set **Root Directory** to `demo` (Framework Preset: `Other`, Build Command: empty, Output Directory: `.`).
