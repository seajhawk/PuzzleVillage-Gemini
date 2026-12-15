# Builds the production /pvg/ PWA bundle and pushes it to https://github.com/seajhawk/pvg
# Live URL: https://seajhawk.github.io/pvg/
$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
  $env:VITE_BASE = '/pvg/'
  npm run build

  $stage = Join-Path ([System.IO.Path]::GetTempPath()) ("pvg-deploy-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $stage | Out-Null
  try {
    Copy-Item -Recurse -Force (Join-Path $repoRoot 'dist\*') $stage
    New-Item -ItemType File -Path (Join-Path $stage '.nojekyll') -Force | Out-Null
    @"
# Puzzle Village (Live PWA)

Play & install offline: **https://seajhawk.github.io/pvg/**

Source repository: **https://github.com/seajhawk/PuzzleVillage-Gemini**
"@ | Set-Content -Path (Join-Path $stage 'README.md') -Encoding UTF8

    Push-Location $stage
    try {
      git init -b main | Out-Null
      git add -A
      git commit -m "Deploy Puzzle Village PWA to /pvg/" | Out-Null
      git remote add origin https://github.com/seajhawk/pvg.git
      git push --force origin main
    } finally {
      Pop-Location
    }
  } finally {
    Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue
  }
} finally {
  Remove-Item Env:VITE_BASE -ErrorAction SilentlyContinue
  Pop-Location
}
