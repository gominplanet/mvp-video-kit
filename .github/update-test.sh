#!/usr/bin/env bash
# Tests scripts/update-kit.mjs: updates a copy of kit 1.0 that a creator has worked in and changed, then undoes it.
# Runs from the kit folder, in bash (Git Bash on Windows).
set -euo pipefail
echo "== update test"
T=.tmp/update-test; rm -rf "$T"; mkdir -p "$T/new"
# kit 1.0 as people downloaded it, and this version
curl -fsSL -o "$T/old.tar.gz" https://codeload.github.com/gominplanet/mvp-video-kit/tar.gz/cdd1686
(cd "$T" && tar -xzf old.tar.gz && mv mvp-video-kit-* base && cp -R base kit)
for f in .claude .gitattributes .github .gitignore CHANGELOG.md CLAUDE.md LICENSE.md README.md assets brands docs edits footage \
  music package.json package-lock.json public remotion.config.ts renders scripts setup.cmd setup.ps1 setup.sh src templates \
  tsconfig.json voiceovers; do cp -R "$f" "$T/new/"; done
K="$T/kit"; N="$T/new"
# a later version that changes the look kit and a guide, and drops one file
echo "// a new kit style" >> "$N/src/broll/kit.tsx"
sed -i.bak 's/^# .*/# A new title/' "$N/docs/look-kit.md"; rm "$N/docs/look-kit.md.bak" "$N/templates/takes.json"
# the creator's work and changes
mkdir -p "$K/footage/acme" "$K/brands/acme" "$K/edits/acme" "$K/renders/acme" "$K/models"
echo clip > "$K/footage/acme/a.mov"; echo brief > "$K/brands/acme/brief.md"; echo video > "$K/renders/acme/A01.mp4"
echo model > "$K/models/ggml-large-v3-turbo.bin"; echo mine > "$K/scripts/my-own.mjs"
echo "- my rule" >> "$K/CLAUDE.md"
{ echo "// my own style"; cat "$K/src/broll/kit.tsx"; } > "$T/x" && mv "$T/x" "$K/src/broll/kit.tsx"                # merges
echo "my note" >> "$K/docs/hooks-and-variations.md"                                                             # kept
sed -i.bak 's/^# .*/# My title/' "$K/docs/look-kit.md"; rm "$K/docs/look-kit.md.bak"                            # clashes
cp -R "$K" "$T/before"
run() { node "$N/scripts/update-kit.mjs" --kit "$K" --new "$N" --base "$T/base" "$@"; }
fail() { echo "update test failed: $1"; exit 1; }

run > "$T/look.txt"; cat "$T/look.txt"
diff -r "$T/before" "$K" || fail "looking changed something"
grep -q "## 1.1.0" "$T/look.txt" || fail "no news"

# a file that can't be written: everything goes back
chmod a-w "$K/setup.sh"
if run --apply > "$T/stop.txt"; then fail "no error on a locked file"; fi
cat "$T/stop.txt"; chmod u+w "$K/setup.sh"
rmdir "$K/.kit-backup"; diff -r "$T/before" "$K" || fail "a stopped update left changes"

run --apply | tee "$T/apply.txt"
for f in footage/acme/a.mov brands/acme/brief.md renders/acme/A01.mp4 models/ggml-large-v3-turbo.bin scripts/my-own.mjs CLAUDE.md \
  docs/hooks-and-variations.md; do cmp "$T/before/$f" "$K/$f" || fail "$f was touched"; done
grep -q "my own style" "$K/src/broll/kit.tsx" && grep -q "a new kit style" "$K/src/broll/kit.tsx" || fail "merge"
grep -q "# A new title" "$K/docs/look-kit.md" || fail "clash: new version not in place"
grep -rq "# My title" "$K"/.kit-backup/*/files/docs/look-kit.md || fail "clash: no backup"
[ ! -e "$K/templates/takes.json" ] && [ -e "$K/docs/kit-rules.md" ] && [ -e "$K/.claude/skills/update-kit/SKILL.md" ] || fail "added or removed files"
grep -q '"version": "1.1' "$K/package.json" || fail "version"
grep -q "from kit 1.0" "$T/apply.txt" || fail "no CLAUDE.md note"
run | grep -q "up to date" || fail "second run"

node "$N/scripts/update-kit.mjs" --kit "$K" --undo
rm -rf "$K/.kit-backup"; diff -r "$T/before" "$K" || fail "undo"
echo "GitHub:"; node scripts/update-kit.mjs --quiet
rm -rf "$T"; echo "update test passed"
