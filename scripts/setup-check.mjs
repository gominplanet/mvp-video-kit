#!/usr/bin/env node
// Checks the kit is ready (Mac or Windows): tools, model, packages, Mac helpers, a PDF browser, and a 3-second test render.
//   node scripts/setup-check.mjs [--no-render]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const {root, WIN, BIN, FFMPEG, WHISPER, onPath} = await import('./lib/tools.mjs');
const rows = [];
// status: ok, NO (to fix) or -- (doesn't apply to this computer)
const ok = (name, good, fix) => rows.push([good ? 'ok ' : 'NO ', name, good ? '' : fix]);
const na = (name, why) => rows.push(['-- ', name, why]);
let lastRun = '';
const runs = (cmd, args) => {
  const r = spawnSync(cmd, args, {encoding: 'utf8', timeout: 60000});
  lastRun = r.error ? r.error.message : `exit ${r.status}: ${(r.stdout + r.stderr).trim().split(/\r?\n/).slice(-2).join(' / ')}`;
  return r.status === 0 ? r.stdout.trim() : null;
};
const exists = (p) => fs.existsSync(path.join(root, p));
const again = WIN ? 'double-click setup.cmd again' : 'run ./setup.sh again';

ok('Node.js 18+', +process.versions.node.split('.')[0] >= 18, again);
// Claude runs the Python scripts as "python3" on both systems (setup.cmd adds a python3 next to Windows' python).
const py = runs('python3', ['-c', 'import sys; print(sys.version_info >= (3, 9))']);
ok('python3 (3.9 or newer)', py === 'True', `(${py === 'True' ? '' : lastRun}) ` + (WIN ? `${again}; if it still fails, turn off "App execution aliases" for python in Windows Settings` : 'brew install python'));
ok('whisper-cli (speech to text)', !!WHISPER, WIN ? again : 'brew install whisper-cpp');
const m = path.join(root, 'models/ggml-large-v3-turbo.bin');
ok('speech model', fs.existsSync(m) && fs.statSync(m).size > 1e9, `${again} (it downloads models/ggml-large-v3-turbo.bin)`);
ok('Remotion packages', exists('node_modules/remotion') && exists('node_modules/@remotion/cli'), 'npm install');
ok('ffmpeg (comes with Remotion)', fs.existsSync(FFMPEG), WIN && process.arch !== 'x64' ? 'Remotion needs a 64-bit Intel or AMD Windows PC (ARM PCs are not supported)' : 'npm install');
if (process.platform === 'darwin') {
  for (const t of ['lip-landmarks', 'denoise', 'person-cutout']) ok(`Mac tool ${t}`, exists(`scripts/.bin/${t}`), `swiftc -O scripts/${t}.swift -o scripts/.bin/${t}`);
  ok('Google Chrome (PDFs)', fs.existsSync('/Applications/Google Chrome.app') || fs.existsSync(path.join(os.homedir(), 'Applications/Google Chrome.app')), 'install Chrome from google.com/chrome');
} else {
  na('lip-sync check, noise cleanup, person cut-out', 'Mac only (they use Apple Vision); everything else works');
  const pf = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
  ok('Chrome or Edge (PDFs)', pf.some((d) => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].some((x) => fs.existsSync(path.join(d, x)))), 'install Chrome from google.com/chrome');
  ok('Git Bash (Claude Code uses it)', !!onPath('bash') || fs.existsSync(path.join(process.env.PROGRAMFILES ?? '', 'Git', 'bin', 'bash.exe')), again);
}
ok('CLAUDE.md filled in', !/<your name/.test(fs.readFileSync(path.join(root, 'CLAUDE.md'), 'utf8')), 'open CLAUDE.md and fill in "About me" (or ask Claude to)');

if (!process.argv.includes('--no-render') && rows.slice(0, 6).every((r) => r[0] === 'ok ')) {
  // a 3-second test: a generated clip and a tone, through the real build and render
  const ff = (args) => spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], {env: {...process.env, DYLD_LIBRARY_PATH: BIN}});
  const tdir = path.join(root, 'edits', '_test', 'setup-test');
  fs.mkdirSync(tdir, {recursive: true});
  fs.mkdirSync(path.join(root, 'footage', '_test'), {recursive: true});
  // a still test card (the bundled ffmpeg has no test-pattern source), drawn with sharp, then 5 s of video from it
  const sharp = (await import('sharp')).default;
  const card = (a, b) => `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1080" height="1920" fill="url(#g)"/><circle cx="540" cy="900" r="260" fill="#fff" opacity="0.25"/></svg>`;
  const png = path.join(root, 'footage', '_test', 'card.png');
  for (const [name, a, b] of [['test-clip', '#22c55e', '#0b63ce'], ['test-clip-2', '#ff4d6d', '#ffb703']]) {
    await sharp(Buffer.from(card(a, b))).png().toFile(png);
    ff(['-loop', '1', '-framerate', '30', '-t', '5', '-i', png, '-c:v', 'libx264', '-g', '10', '-bf', '0', '-pix_fmt', 'yuv420p', path.join(root, 'footage', '_test', `${name}.mp4`)]);
  }
  fs.rmSync(png);
  ff(['-f', 'lavfi', '-i', 'sine=frequency=220:duration=3', '-c:a', 'libmp3lame', path.join(tdir, 'voice-19lufs.mp3')]);
  const words = [['This', 0.2, 0.5], ['is', 0.5, 0.7], ['a', 0.7, 0.8], ['test.', 0.8, 1.3], ['It', 1.6, 1.8], ['works.', 1.8, 2.6]];
  fs.writeFileSync(path.join(tdir, 'words.json'), JSON.stringify({audio_duration_secs: 3, words: words.map(([text, start, end]) => ({text, start, end}))}));
  fs.writeFileSync(path.join(tdir, 'plan.json'), JSON.stringify({brand: '_test', voice: 'voice-19lufs.mp3', tail: 0.3,
    lines: [{text: 'This is a test.', shots: [{clip: 'test-clip', in: 0.2}]}, {text: 'It works.', shots: [{clip: 'test-clip-2', in: 0.5}]}],
    look: {font: 'anton', captionStyle: 'pop', titles: [{style: 'highlight', text: 'SETUP OK', at: 0.1, dur: 2.5, y: 0.3}]}}));
  const run = (args) => spawnSync(process.execPath, args, {cwd: root, encoding: 'utf8'});
  let r = run(['scripts/broll-index.mjs', '--dir', 'footage/_test', '--out', 'footage/_test/.index']);
  if (r.status === 0) r = run(['scripts/broll-build.mjs', 'setup-test', '--edits', 'edits/_test', '--index', 'footage/_test/.index/index.json']);
  if (r.status === 0) r = run(['scripts/th-render.mjs', 'setup-test', '--edits', 'edits/_test', '--scale', '0.5', '--out', 'renders/_test/setup-test.mp4']);
  ok('test render (renders/_test/setup-test.mp4)', r.status === 0 && exists('renders/_test/setup-test.mp4'), (r.stderr || r.stdout || '').trim().split('\n').slice(-6).join('\n      '));
}
const {version} = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
console.log(`\nMVP Video Kit ${version} · setup check\n`);
for (const [s, n, f] of rows) console.log(`  ${s} ${n}${f ? `\n      ${s === '-- ' ? '' : 'fix: '}${f}` : ''}`);
const bad = rows.filter((r) => r[0] === 'NO ').length;
console.log(bad ? `\n${bad} to fix. Ask Claude: "run /setup-check and help me fix it".` : '\nAll set. In Claude Code, try /new-brand.');
const update = spawnSync(process.execPath, [path.join(root, 'scripts', 'update-kit.mjs'), '--quiet'], {encoding: 'utf8', timeout: 10000}).stdout?.trim();
if (update) console.log(`\n${update}`);
process.exit(bad ? 1 : 0);
