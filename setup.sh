#!/bin/bash
# MVP Video Kit installer for macOS. Safe to run again: it skips what's already there.
#   ./setup.sh
# Installs: Homebrew (asks for your Mac password), Node.js, whisper.cpp + its speech model (1.5 GB),
# the kit's Node packages (Remotion), and builds the three Mac helper tools. Then runs a test render.
set -e
cd "$(dirname "$0")"
say() { printf '\n\033[1m== %s\033[0m\n' "$1"; }

if [ "$(uname)" != "Darwin" ]; then echo "This installer is for macOS. See docs/windows-later.md."; exit 1; fi

say "Xcode command line tools (Swift, git)"
if ! xcode-select -p >/dev/null 2>&1; then
  xcode-select --install || true
  echo "A window opened to install the command line tools. Finish it, then run ./setup.sh again."; exit 0
fi

say "Homebrew"
# Homebrew may be installed but not on this window's path yet (BREW_PATHS overrides where to look, for testing)
for b in ${BREW_PATHS:-/opt/homebrew/bin/brew /usr/local/bin/brew}; do
  if ! command -v brew >/dev/null 2>&1 && [ -x "$b" ]; then eval "$("$b" shellenv)"; fi
done
if ! command -v brew >/dev/null 2>&1; then
  if [ ! -t 0 ]; then
    echo "Homebrew isn't installed yet, and its installer needs your Mac password typed in Terminal."
    echo "Open Terminal (Applications > Utilities), then paste these two lines:"
    echo "  cd \"$PWD\""
    echo "  ./setup.sh"
    exit 2
  fi
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  for b in ${BREW_PATHS:-/opt/homebrew/bin/brew /usr/local/bin/brew}; do [ -x "$b" ] && eval "$("$b" shellenv)" && break; done
  command -v brew >/dev/null 2>&1 || { echo "Homebrew didn't finish installing. Run ./setup.sh again."; exit 1; }
fi
# every new Terminal window (and Claude) finds Homebrew's tools
if ! grep -qs "brew shellenv" "$HOME/.zprofile"; then
  echo "eval \"\$($(command -v brew) shellenv)\"" >> "$HOME/.zprofile"
  echo "Added Homebrew to ~/.zprofile."
fi

say "Node.js and whisper.cpp"
command -v node >/dev/null 2>&1 || brew install node
command -v whisper-cli >/dev/null 2>&1 || brew install whisper-cpp
command -v python3 >/dev/null 2>&1 || brew install python

say "Speech model (about 1.5 GB, once)"
mkdir -p models
if [ ! -s models/ggml-large-v3-turbo.bin ]; then
  curl -L --fail -o models/ggml-large-v3-turbo.bin.part https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin
  mv models/ggml-large-v3-turbo.bin.part models/ggml-large-v3-turbo.bin
fi

say "Kit packages (Remotion)"
npm ci --no-fund --no-audit 2>/dev/null || npm install --no-fund --no-audit

say "Mac helper tools"
mkdir -p scripts/.bin
for t in lip-landmarks denoise person-cutout; do
  [ -x scripts/.bin/$t ] || swiftc -O -suppress-warnings scripts/$t.swift -o scripts/.bin/$t
done

say "Google Chrome (for PDFs)"
if [ ! -d "/Applications/Google Chrome.app" ] && [ ! -d "$HOME/Applications/Google Chrome.app" ]; then
  echo "Google Chrome isn't installed. Install it from google.com/chrome to make PDFs (everything else works without it)."
fi

say "Checking everything"
node scripts/setup-check.mjs || true
echo
echo "Setup finished. Open the kit's folder in the Claude app's Code tab and type /setup-check."
