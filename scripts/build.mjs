import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from '../server/load-env.js';

loadEnvFile();

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(rootDir, 'public');
const outDir = path.join(rootDir, 'dist');

function resolveSocketUrl(rawValue) {
  const value = String(rawValue ?? '')
    .trim()
    .replace(/\/+$/, '');
  if (!value) return '';

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('SOCKET_SERVER_URL must be a valid http(s) URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('SOCKET_SERVER_URL must start with http:// or https://.');
  }
  return value;
}

const socketUrl = resolveSocketUrl(process.env.SOCKET_SERVER_URL);

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await cp(publicDir, outDir, { recursive: true });

const configSource = `window.__REALTIME_SOCKET_DEMO_CONFIG__ = ${JSON.stringify({
  socketUrl,
  live: Boolean(socketUrl),
})};\n`;

await writeFile(path.join(outDir, 'config.js'), configSource, 'utf8');

console.log(
  socketUrl
    ? `Built static client in dist/ (live mode: connects to ${socketUrl}).`
    : 'Built static client in dist/ (standalone demo mode: no backend URL configured).',
);
