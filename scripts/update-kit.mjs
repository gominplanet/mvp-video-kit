#!/usr/bin/env node
// Updates the kit from GitHub and leaves the creator's own work alone.
//   node scripts/update-kit.mjs            is there a newer version, what's new, what would change (changes nothing)
//   node scripts/update-kit.mjs --apply    update: back up, replace the kit's files, keep theirs
//   node scripts/update-kit.mjs --undo     put back the files the last update replaced
//   node scripts/update-kit.mjs --quiet    one line if there is a newer version, nothing otherwise
//
// Only files that belong to the kit (the ones in its GitHub repository) are ever touched. CLAUDE.md and everything in
// footage, brands, voiceovers, music, edits, renders and models is the creator's. A kit file the creator changed is
// merged with the new version; where both changed the same lines, the new version goes in and theirs is in the backup.
// For tests: --new <folder> --base <folder> use local copies instead of GitHub; --kit <folder> is the kit to update.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';

const REPO = 'gominplanet/mvp-video-kit';
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? path.resolve(args[i + 1]) : null; };
const has = (n) => args.includes(n);
const root = opt('--kit') ?? path.resolve(import.meta.dirname, '..');
const WIN = process.platform === 'win32';
const BACKUPS = path.join(root, '.kit-backup');
// 1.0.0 was corrected a few times under the same number: the copies people may have downloaded.
const BASES = {'1.0.0': ['cdd1686', 'c8dad42', '50eca0c', '1827fbe']};

const version = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
const newer = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const quit = (msg, code = 0) => { console.log(msg); process.exit(code); };

// ---- whose file is it ----
const THEIRS = /^(CLAUDE\.md$|node_modules\/|models\/|tools\/|\.git\/|\.tmp\/|\.kit-backup\/|\.env)/i;
const DATA = /^(footage|brands|voiceovers|music|edits|renders|public)\//i;
const KIT_IN_DATA = /^(brands\/_template\/.+|[a-z]+\/README\.md)$/i;
const isKitFile = (f) => !THEIRS.test(f) && !f.split('/').includes('..') && (!DATA.test(f) || KIT_IN_DATA.test(f));
const list = (dir, sub = '') => fs.readdirSync(path.join(dir, sub), {withFileTypes: true}).flatMap((e) => {
  const f = sub ? `${sub}/${e.name}` : e.name;
  return e.isDirectory() ? (e.name === 'node_modules' || e.name === '.git' ? [] : list(dir, f)) : e.isFile() ? [f] : [];
});
// text is compared without Windows line endings, so a re-saved file doesn't count as changed
const read = (dir, f) => {
  const p = path.join(dir, f);
  if (!dir || !fs.existsSync(p)) return null;
  const b = fs.readFileSync(p);
  return b.includes(0) || /\.(pdf|png|jpe?g|mp3|wav)$/i.test(f) ? b : Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n'));
};
const same = (a, b) => (a === null || b === null ? a === b : a.equals(b));

// ---- GitHub ----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mvp-kit-'));
process.on('exit', () => fs.rmSync(tmp, {recursive: true, force: true}));
const get = async (url, ms) => {
  const r = await fetch(url, {signal: AbortSignal.timeout(ms)});
  if (!r.ok) throw Object.assign(new Error(`${r.status} from ${new URL(url).host}`), {status: r.status});
  return r;
};
const latest = async (ms = 20000) => JSON.parse(await (await get(`https://raw.githubusercontent.com/${REPO}/main/package.json`, ms)).text()).version;
const download = async (ref) => {
  const dir = path.join(tmp, ref.replace(/\W+/g, '-'));
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'kit.tar.gz'), Buffer.from(await (await get(`https://codeload.github.com/${REPO}/tar.gz/${ref}`, 180000)).arrayBuffer()));
  const tar = WIN ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  const r = spawnSync(tar, ['-xzf', 'kit.tar.gz'], {cwd: dir, encoding: 'utf8'});
  const top = fs.readdirSync(dir, {withFileTypes: true}).find((e) => e.isDirectory());
  if (r.status !== 0 || !top) throw new Error(`couldn't unpack the download: ${r.error?.message ?? r.stderr}`);
  return path.join(dir, top.name);
};
// the version this kit started from, to tell the creator's own changes from the kit's
const findBase = async (v) => {
  if (!BASES[v]) { try { return await download(`refs/tags/v${v}`); } catch (e) { if (e.status === 404) return null; throw e; } }
  let best = null, score = -1;
  for (const ref of BASES[v]) {
    const dir = await download(ref), files = list(dir).filter(isKitFile);
    const n = files.filter((f) => same(read(dir, f), read(root, f))).length / files.length;
    if (n > score) { best = dir; score = n; }
    if (n === 1) break;
  }
  return best;
};

// ---- packages and Mac tools ----
const refresh = (before) => {
  const deps = (s) => { const j = JSON.parse(s ?? '{}'); delete j.version; if (j.packages?.['']) delete j.packages[''].version; return JSON.stringify(j); };
  const lock = read(root, 'package-lock.json');
  if (fs.existsSync(path.join(root, 'node_modules')) && deps(before['package-lock.json']) !== deps(lock)) {
    console.log('Updating the video engine (npm)...');
    const r = spawnSync('npm ci --no-audit --no-fund || npm install --no-audit --no-fund', {cwd: root, shell: true, stdio: 'inherit'});
    if (r.status !== 0) console.log(`npm didn't finish: run the installer again (${WIN ? 'setup.cmd' : './setup.sh'}).`);
  }
  if (process.platform !== 'darwin') return;
  for (const t of ['lip-landmarks', 'denoise', 'person-cutout']) {
    const src = `scripts/${t}.swift`, bin = path.join(root, 'scripts', '.bin', t);
    if (!fs.existsSync(bin) || !(src in before) || same(before[src], read(root, src))) continue;
    console.log(`Rebuilding the Mac tool ${t}...`);
    const r = spawnSync('swiftc', ['-O', '-suppress-warnings', path.join(root, src), '-o', bin], {encoding: 'utf8'});
    if (r.status !== 0) console.log(`  ${t} didn't build: run ./setup.sh again.`);
  }
};

// ---- backup and undo ----
// removes a kit file, and its folder when that leaves it empty
const drop = (f) => {
  fs.rmSync(path.join(root, f), {force: true});
  for (let d = path.dirname(f); d !== '.'; d = path.dirname(d)) {
    const p = path.join(root, d);
    if (!fs.existsSync(p)) continue;
    if (fs.readdirSync(p).length) break;
    fs.rmdirSync(p);
  }
};
const restore = (dir) => {
  const b = JSON.parse(fs.readFileSync(path.join(dir, 'backup.json'), 'utf8'));
  for (const f of b.added) drop(f);
  const stuck = [];
  for (const f of b.saved) {
    const from = path.join(dir, 'files', f), to = path.join(root, f);
    try {
      if (fs.existsSync(to) && fs.readFileSync(to).equals(fs.readFileSync(from))) continue;
      fs.mkdirSync(path.dirname(to), {recursive: true});
      fs.copyFileSync(from, to);
      if (!WIN) fs.chmodSync(to, fs.statSync(from).mode & 0o777);
    } catch { stuck.push(f); }
  }
  return stuck;
};
if (has('--undo')) {
  const last = fs.existsSync(BACKUPS) ? fs.readdirSync(BACKUPS).filter((d) => fs.existsSync(path.join(BACKUPS, d, 'backup.json'))).sort().at(-1) : null;
  if (!last) quit('There is no update to undo.');
  const dir = path.join(BACKUPS, last), b = JSON.parse(fs.readFileSync(path.join(dir, 'backup.json'), 'utf8'));
  // anything changed since the update is saved too, so undoing never loses work
  for (const f of [...b.saved, ...b.added]) {
    const cur = path.join(root, f);
    if (!fs.existsSync(cur)) continue;
    const to = path.join(dir, 'before-undo', f);
    fs.mkdirSync(path.dirname(to), {recursive: true}); fs.copyFileSync(cur, to);
  }
  const before = Object.fromEntries([...b.saved, ...b.added, 'package-lock.json'].map((f) => [f, read(root, f)]));
  const stuck = restore(dir);
  if (stuck.length) quit(`These files couldn't be put back: ${stuck.join(', ')}. Close them in other programs and run --undo again.`, 1);
  fs.renameSync(path.join(dir, 'backup.json'), path.join(dir, 'undone.json'));
  refresh(before);
  quit(`Back to version ${b.from}. The ${b.to} files are in .kit-backup/${last}/before-undo.`);
}

// ---- is there a newer version ----
const mine = version(root);
if (has('--quiet')) {
  try { const v = await latest(4000); if (newer(v, mine)) console.log(`MVP Video Kit ${v} is out (this is ${mine}). Say "update the kit" to get it.`); } catch { /* offline: say nothing */ }
  process.exit(0);
}
if (fs.existsSync(path.join(root, '.git'))) quit('This kit is a git clone: update it with "git pull".');
let next = opt('--new'), base = opt('--base');
if (!next) {
  try {
    const v = await latest();
    if (!newer(v, mine)) quit(`The kit is up to date (version ${mine}).`);
    next = await download(`refs/tags/v${v}`);
    base = await findBase(mine);
  } catch (e) {
    quit(`Couldn't reach GitHub (${e.message}). Nothing was changed. Check the internet connection and try again.`, 1);
  }
  // the new version's own updater does the work, so a fix to the updater counts straight away
  const up = path.join(next, 'scripts', 'update-kit.mjs');
  if (fs.existsSync(up)) process.exit(spawnSync(process.execPath, [up, ...args, '--kit', root, '--new', next, ...(base ? ['--base', base] : [])], {stdio: 'inherit'}).status ?? 1);
}
const to = version(next);
if (!newer(to, mine)) quit(`The kit is up to date (version ${mine}).`);

// ---- what changes ----
const plan = {add: [], replace: [], remove: [], merge: [], clash: [], keep: []};
const merged = {};
const merge = (f, ours, old, theirs) => {
  if (!old || [ours, old, theirs].some((b) => b.includes(0)) || /\.(pdf|png|jpe?g|mp3|wav)$/i.test(f)) return null;
  const p = ['ours', 'old', 'new'].map((n) => path.join(tmp, `merge-${n}`));
  [ours, old, theirs].forEach((b, i) => fs.writeFileSync(p[i], b));
  const r = spawnSync('git', ['merge-file', '-p', ...p], {maxBuffer: 1 << 26});
  return r.status === 0 ? r.stdout : null; // git missing, or both changed the same lines
};
for (const f of list(next).filter(isKitFile)) {
  const cur = read(root, f), old = read(base, f), neu = read(next, f);
  if (same(cur, neu)) continue;
  if (cur === null) plan.add.push(f);
  else if (same(cur, old)) plan.replace.push(f);
  else if (old && same(old, neu)) plan.keep.push(f);
  else if ((merged[f] = merge(f, cur, old, neu))) plan.merge.push(f);
  else plan.clash.push(f);
}
if (base) for (const f of list(base).filter(isKitFile)) {
  if (fs.existsSync(path.join(next, f)) || !fs.existsSync(path.join(root, f))) continue;
  (same(read(root, f), read(base, f)) ? plan.remove : plan.keep).push(f);
}
const log = read(next, 'CHANGELOG.md')?.toString() ?? '';
const news = log.split(/^(?=## )/m).filter((s) => /^## (\d+\.\d+\.\d+)/.test(s) && newer(s.match(/^## (\d+\.\d+\.\d+)/)[1], mine)).join('').trim();
const show = (title, files) => { if (files.length) console.log(`\n${title}\n${files.map((f) => `  ${f}`).join('\n')}`); };
const clashTitle = base ? 'You and the kit both changed the same lines here. The new version goes in; yours is kept in the backup to re-apply'
  : "These differ from the new version, and the version you started from isn't known. The new ones go in; yours are kept in the backup";

if (!has('--apply')) {
  console.log(`MVP Video Kit ${to} is out. This kit is ${mine}.`);
  if (news) console.log(`\nWhat's new\n\n${news}`);
  console.log(`\nThe update replaces ${plan.replace.length} kit files, adds ${plan.add.length} and removes ${plan.remove.length}.`);
  show('Your own changes to these kit files are kept, with the new version merged in', plan.merge);
  show("Your own changes to these kit files are kept (this update doesn't touch them)", plan.keep);
  show(clashTitle, plan.clash);
  console.log('\nYour CLAUDE.md, footage, brands, voiceovers, music, edits and renders are not touched. Nothing has changed yet.');
  quit('To update: node scripts/update-kit.mjs --apply');
}

// ---- update ----
const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
const dir = path.join(BACKUPS, `${stamp}-v${mine}`);
const writes = [...plan.add, ...plan.replace, ...plan.merge, ...plan.clash];
// package.json goes last: an update that's cut off still says the old version, so it can be run again
writes.sort((a, b) => (a === 'package.json') - (b === 'package.json'));
const saved = [...plan.replace, ...plan.merge, ...plan.clash, ...plan.remove];
const before = Object.fromEntries([...writes, ...saved, 'package-lock.json'].map((f) => [f, read(root, f)]));
for (const f of saved) {
  fs.mkdirSync(path.dirname(path.join(dir, 'files', f)), {recursive: true});
  fs.copyFileSync(path.join(root, f), path.join(dir, 'files', f));
}
fs.mkdirSync(dir, {recursive: true});
fs.writeFileSync(path.join(dir, 'backup.json'), JSON.stringify({from: mine, to, saved, added: plan.add}, null, 1));
try {
  for (const f of writes) {
    const dst = path.join(root, f), src = path.join(next, f);
    fs.mkdirSync(path.dirname(dst), {recursive: true});
    if (plan.merge.includes(f)) fs.writeFileSync(dst, /\.(cmd|ps1)$/i.test(f) ? merged[f].toString().replace(/\n/g, '\r\n') : merged[f]);
    else fs.writeFileSync(dst, fs.readFileSync(src));
    if (!WIN) fs.chmodSync(dst, fs.statSync(src).mode & 0o777);
  }
  for (const f of plan.remove) drop(f);
} catch (e) {
  const stuck = restore(dir);
  if (stuck.length) quit(`The update stopped (${e.message}), and these files couldn't be put back: ${stuck.join(', ')}. The old ones are in .kit-backup/${path.basename(dir)}/files: close other programs, then run --undo.`, 1);
  fs.rmSync(dir, {recursive: true, force: true});
  quit(`The update stopped (${e.message}), and every file was put back as it was. Close any open kit files and try again.`, 1);
}
refresh(before);
console.log(`Updated from ${mine} to ${to}: ${plan.replace.length} files replaced, ${plan.add.length} added, ${plan.remove.length} removed.`);
show('Your changes were kept and merged with the new version', plan.merge);
show('Your changes were kept as they were', plan.keep);
show(`${clashTitle} (.kit-backup/${path.basename(dir)}/files)`, plan.clash);
if (!/^@docs\/kit-rules\.md/m.test(read(root, 'CLAUDE.md')?.toString() ?? '')) {
  console.log('\nFor Claude: this CLAUDE.md is from kit 1.0, with the kit\'s rules written in it. They now live in docs/kit-rules.md,\n'
    + 'so updates can improve them. See step 4 of .claude/skills/update-kit/SKILL.md.');
}
console.log(`\nThe old files are in .kit-backup/${path.basename(dir)} (to go back: node scripts/update-kit.mjs --undo).`);
console.log('Next: node scripts/setup-check.mjs');
