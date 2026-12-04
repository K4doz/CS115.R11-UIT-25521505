# Biên dịch báo cáo trên máy: XeLaTeX -> biber -> XeLaTeX x2
# Chạy:  powershell -ExecutionPolicy Bypass -File report\build.ps1
$ErrorActionPreference = 'Stop'
# Ưu tiên MiKTeX (tự cài gói thiếu); máy có cả TinyTeX nhưng TinyTeX thiếu polyglossia
$miktex = "$env:LOCALAPPDATA\Programs\MiKTeX\miktex\bin\x64"
if (Test-Path $miktex) { $env:Path = "$miktex;$env:Path" }
Set-Location $PSScriptRoot
$out = 'build'
New-Item -ItemType Directory -Force $out | Out-Null

function Run($cmd, $argList) {
    & $cmd @argList
    if ($LASTEXITCODE -ne 0) { throw "$cmd lỗi (xem $out\main.log)" }
}

$tex = @('-interaction=nonstopmode', '-halt-on-error', "-output-directory=$out", 'main.tex')
Run xelatex $tex
Run biber @("--input-directory=$out", "--output-directory=$out", 'main')
Run xelatex $tex
Run xelatex $tex

Copy-Item "$out\main.pdf" 'main.pdf' -Force
Write-Host "Xong: report\main.pdf"
