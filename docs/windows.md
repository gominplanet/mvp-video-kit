# MVP Video Kit on Windows

The kit runs on Windows 10 and 11 (64-bit, Intel or AMD) as well as on a Mac. Install it with `setup.cmd` (see the
setup guide); after that you use it exactly the same way, with the same commands and the same rules.

## What's the same

Everything that makes the videos: the skills, scripts, plans, look kit, captions, music fitting, transcription and
every check. Claude runs the same commands on both systems (Claude Code uses Git Bash on Windows, and the installer
adds a `python3` command so the Python scripts start the same way).

## What's different

| | Mac | Windows |
|---|---|---|
| Installer | `./setup.sh` in Terminal (Homebrew) | double-click `setup.cmd` (winget) |
| Speech to text | whisper.cpp from Homebrew | the same whisper.cpp version, downloaded into `tools\whisper` |
| Video engine and FFmpeg | Remotion, with its own FFmpeg | the same |
| PDFs | Google Chrome | Google Chrome or Microsoft Edge |
| Lip-sync check (`lip-landmarks`) | yes | not yet: watch the first render's lips instead |
| Noise cleanup (`denoise`) | yes | not yet |
| Person cut-out (`person-cutout`) | yes | not yet |
| Render speed | fastest on Apple silicon | depends on the PC; a long 4K render can take a while |

The three extras use Apple's own frameworks (Vision and Accelerate). Windows versions would need other libraries
(MediaPipe for lips and cut-outs, a Python noise reducer); they may come later.

## Good to know

- **Keep the kit out of OneDrive.** Windows often syncs Documents and Desktop to OneDrive. A short local path such as
  `C:\Users\you\mvp-video-kit` works best.
- **Restart the Claude app after setup.** It reads the new tools' locations when it starts.
- **Capital letters don't make a different file**, on Windows as on a Mac: `Acme\clip.mp4` and `acme\clip.mp4` are the
  same file, so the kit never writes an output where it could land on an input.
- **Windows on ARM** (Snapdragon laptops) isn't supported: the video engine has no ARM build for Windows yet.
