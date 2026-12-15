# MVP Video Kit installer for Windows 10/11 (64-bit Intel or AMD).
# Double-click setup.cmd, which runs this file. Running it again is safe: it skips what's already done.
#
# It installs (with winget, Windows' own installer): Node.js, Python and Git (Claude Code needs Git Bash);
# then whisper.cpp (speech to text, runs on this PC), the speech model, and the video engine (Remotion);
# then checks everything with a 3-second test render.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Windows PowerShell downloads crawl with the progress bar on
Set-Location -LiteralPath $PSScriptRoot
$Kit = $PSScriptRoot

function Step($t) { Write-Host ''; Write-Host "== $t" -ForegroundColor Cyan }
function Fail($t) { Write-Host ''; Write-Host $t -ForegroundColor Red; exit 1 }
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Has($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Winget-Install($id, $what) {
  if (-not (Has 'winget')) {
    Fail "$what is missing, and so is winget (Windows' own installer). Install 'App Installer' from the Microsoft Store, then double-click setup.cmd again. Or install $what yourself and run setup.cmd again."
  }
  Write-Host "Installing $what (Windows may ask you to allow it)..."
  & winget install -e --id $id --accept-source-agreements --accept-package-agreements --silent
  Refresh-Path
}
function Add-UserPath($dir) {
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not $user) { $user = '' }
  if (($user -split ';') -notcontains $dir) {
    [Environment]::SetEnvironmentVariable('Path', ($dir + ';' + $user).TrimEnd(';'), 'User')
  }
  if ($env:GITHUB_PATH) { Add-Content -Path $env:GITHUB_PATH -Value $dir }   # the kit's own install test
  Refresh-Path
}

Write-Host 'MVP Video Kit setup (Windows)' -ForegroundColor Cyan

# ---- this PC ----
if ($env:PROCESSOR_ARCHITECTURE -ne 'AMD64' -and $env:PROCESSOR_ARCHITEW6432 -ne 'AMD64') {
  Fail "This PC is $($env:PROCESSOR_ARCHITECTURE). The video engine (Remotion) needs a 64-bit Intel or AMD Windows PC; Windows on ARM is not supported yet."
}
# Files from a downloaded zip carry a 'from the internet' mark that can block scripts: remove it inside the kit.
Get-ChildItem -LiteralPath $Kit -Recurse -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue

# ---- Node.js, Python, Git, Visual C++ runtime ----
Step 'Node.js, Python and Git'
$nodeOk = $false
if (Has 'node') { $v = "$(& node -v)".TrimStart('v').Split('.')[0]; $nodeOk = ([int]$v -ge 18) }
if (-not $nodeOk) { Winget-Install 'OpenJS.NodeJS.LTS' 'Node.js' }
if (-not (Has 'node')) { Fail 'Node.js did not install. Install the LTS version from nodejs.org, then double-click setup.cmd again.' }

function Find-Python {
  foreach ($c in @(@('python'), @('py', '-3'))) {
    if (Has $c[0]) {
      try {
        $args2 = @(); if ($c.Count -gt 1) { $args2 += $c[1] }
        $exe = (& $c[0] @args2 -c 'import sys; print(sys.executable if sys.version_info >= (3, 9) else str())' 2>$null)
        if ($LASTEXITCODE -eq 0 -and $exe -and (Test-Path $exe) -and ($exe -notmatch 'WindowsApps')) { return $exe.Trim() }
      } catch { }
    }
  }
  return $null
}
$py = Find-Python
if (-not $py) { Winget-Install 'Python.Python.3.12' 'Python'; $py = Find-Python }
if (-not $py) {
  $guess = Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe", "$env:ProgramFiles\Python3*\python.exe" -ErrorAction SilentlyContinue | Select-Object -Last 1
  if ($guess) { $py = $guess.FullName; Add-UserPath (Split-Path $py); Add-UserPath (Join-Path (Split-Path $py) 'Scripts') }
}
if (-not $py) { Fail 'Python did not install. Install Python 3.12 from python.org (tick "Add python.exe to PATH"), then double-click setup.cmd again.' }
Write-Host "Python: $py"

# Claude runs the kit's Python scripts as "python3", as on a Mac. Windows' Python is "python", so add a python3 next to it.
$pyDir = Split-Path $py
$py3 = Join-Path $pyDir 'python3.exe'
if (-not (Test-Path $py3)) {
  try { Copy-Item -LiteralPath $py -Destination $py3 }
  catch {
    # Python installed for all users (not writable): a small private Python environment with its own python3
    $venv = Join-Path $env:LOCALAPPDATA 'mvp-video-kit\python'
    if (-not (Test-Path (Join-Path $venv 'Scripts\python.exe'))) { & $py -m venv $venv }
    $pyDir = Join-Path $venv 'Scripts'
    Copy-Item -LiteralPath (Join-Path $pyDir 'python.exe') -Destination (Join-Path $pyDir 'python3.exe') -Force
  }
}
Add-UserPath $pyDir
$where3 = (& where.exe python3 2>$null) -join ', '
Write-Host "python3: $where3"
# Python reads and prints text as UTF-8 (the kit's scripts also ask for it themselves).
[Environment]::SetEnvironmentVariable('PYTHONUTF8', '1', 'User'); $env:PYTHONUTF8 = '1'

if (-not (Has 'git') -and -not (Test-Path "$env:ProgramFiles\Git\bin\bash.exe")) { Winget-Install 'Git.Git' 'Git (Claude Code uses its Git Bash)' }

if (-not ((Test-Path "$env:WINDIR\System32\vcruntime140.dll") -and (Test-Path "$env:WINDIR\System32\vcruntime140_1.dll"))) {
  Winget-Install 'Microsoft.VCRedist.2015+.x64' 'the Microsoft Visual C++ runtime'
}

# ---- whisper.cpp (speech to text) ----
Step 'whisper.cpp (speech to text, runs on this PC)'
$wDir = Join-Path $Kit 'tools\whisper'
$wExe = Join-Path $wDir 'whisper-cli.exe'
if (-not (Test-Path $wExe)) {
  # pinned release, checked against its SHA-256 so a changed download is never run
  $url = 'https://github.com/ggml-org/whisper.cpp/releases/download/b5454/whisper-bin-x64.zip'
  $sha = '6ba69e3482d7826214f90a6a9c84ca07782aec1e1d0c6a7c30c994fd5d816ccb'
  $zip = Join-Path $env:TEMP 'mvp-whisper-bin-x64.zip'
  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
  if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $sha) { Remove-Item $zip; Fail 'The whisper.cpp download did not match its checksum. Try again later.' }
  $tmp = Join-Path $env:TEMP 'mvp-whisper-unzip'
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive -LiteralPath $zip -DestinationPath $tmp
  New-Item -ItemType Directory -Force -Path $wDir | Out-Null
  $found = Get-ChildItem $tmp -Recurse -Filter 'whisper-cli.exe' | Select-Object -First 1
  Copy-Item -Path (Join-Path $found.DirectoryName '*') -Destination $wDir -Recurse -Force
  Remove-Item $tmp -Recurse -Force; Remove-Item $zip
}
Write-Host "whisper-cli: $wExe"

# ---- speech model ----
Step 'Speech model (about 1.5 GB, once)'
$model = Join-Path $Kit 'models\ggml-large-v3-turbo.bin'
if (-not ((Test-Path $model) -and ((Get-Item $model).Length -gt 1000000000))) {
  New-Item -ItemType Directory -Force -Path (Split-Path $model) | Out-Null
  & curl.exe -L --fail --retry 3 -o "$model.part" 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin'
  if ($LASTEXITCODE -ne 0) { Fail 'The model download stopped. Check the internet connection and double-click setup.cmd again.' }
  Move-Item -Force "$model.part" $model
}

# ---- Remotion ----
Step 'Kit packages (Remotion)'
& npm.cmd ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { & npm.cmd install --no-audit --no-fund }
if ($LASTEXITCODE -ne 0) { Fail 'npm could not install the kit packages. Ask Claude: "run /setup-check and help me fix it".' }

# ---- check ----
Step 'Checking everything'
& node scripts/setup-check.mjs
Write-Host ''
Write-Host 'Setup finished. Restart the Claude app (so it sees the new tools), open this folder in the Code tab and type /setup-check.' -ForegroundColor Green
