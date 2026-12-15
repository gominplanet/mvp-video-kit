# Windows: later

The kit runs on macOS today. Windows support is planned. What stands in the way, for whoever ports it:

| Part | Mac today | Windows plan |
|---|---|---|
| Installer | `setup.sh` (Homebrew) | a PowerShell `setup.ps1` with winget (Node, Python, Git) |
| Speech to text | whisper.cpp from Homebrew (`whisper-cli`) | the whisper.cpp Windows release; set its path in `scripts/lib/common.py` and `scripts/th-transcribe.mjs` |
| FFmpeg | bundled with Remotion (`compositor-darwin-*`) | also bundled (`compositor-win32-x64-msvc`); the Node scripts already pick it by platform; the Python scripts need the same change |
| Lip-sync check, noise cleanup, person cut-out | Swift tools using Apple Vision and Accelerate | no direct match: MediaPipe for lip landmarks and cut-outs, a Python noise reducer |
| PDFs | Google Chrome on its macOS path | Chrome's Windows path in `scripts/doc-pdf.py` |
| Paths | `/` and a case-insensitive disk | the same rules: never write an output where it could land on an input |

Everything else (the skills, plans, look kit, checks) is plain Node, Python and Remotion and should run as is.
