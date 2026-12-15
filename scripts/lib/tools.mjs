// Where the kit's tools are, on a Mac or on Windows: Remotion's bundled ffmpeg and ffprobe, the local whisper.cpp,
// the speech model, Remotion's command line and Python.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

export const root = path.resolve(import.meta.dirname, '..', '..');
export const WIN = process.platform === 'win32';
export const EXE = WIN ? '.exe' : '';

// npm installs only this computer's compositor: darwin-arm64, darwin-x64, win32-x64-msvc or linux-x64-gnu.
const suffix = {win32: '-msvc', linux: '-gnu'}[process.platform] ?? '';
export const BIN = path.join(root, 'node_modules', '@remotion', `compositor-${process.platform}-${process.arch}${suffix}`);
export const FFMPEG = path.join(BIN, 'ffmpeg' + EXE);
export const FFPROBE = path.join(BIN, 'ffprobe' + EXE);
export const ENV = {...process.env, DYLD_LIBRARY_PATH: BIN};

export const MODEL = path.join(root, 'models', 'ggml-large-v3-turbo.bin');

// whisper.cpp: the copy setup.ps1 puts in tools/whisper (Windows), Homebrew's (Mac), or one on the PATH.
const onPath = (name) => {
  const r = WIN ? spawnSync('where', [name], {encoding: 'utf8'}) : spawnSync('sh', ['-c', `command -v ${name}`], {encoding: 'utf8'});
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null;
};
export const WHISPER = [path.join(root, 'tools', 'whisper', 'whisper-cli' + EXE), '/opt/homebrew/bin/whisper-cli', '/usr/local/bin/whisper-cli']
  .find((p) => fs.existsSync(p)) ?? onPath('whisper-cli');

// Remotion's CLI, run with this Node (npx is a .cmd file on Windows, which Node won't start without a shell).
export const REMOTION = [process.execPath, path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js')];

// Python: python3 on a Mac; on Windows the python.org install is "python" (or the "py" launcher).
export const PYTHON = WIN ? (onPath('python') ? 'python' : 'py') : 'python3';
export {onPath};
