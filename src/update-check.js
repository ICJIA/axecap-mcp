// "Is a newer axecap published?" — notify only, never self-update.
//
// Auto-updating an audit tool would mean silently fetching and running new
// code (a supply-chain risk, and results could change mid-session), so this
// module only reports staleness and prints the right update command for how
// axecap was installed. The npm lookup is cached on disk for 24h, bounded by
// a short timeout, skipped offline without complaint, and can be disabled
// with AXECAP_NO_UPDATE_CHECK=1.

import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { fetchLatestVersion, isValidVersion } from './version.js';

export const PACKAGE_NAME = '@icjia/axecap';
export const CHECK_TTL_MS = 24 * 60 * 60 * 1000;
export const CHECK_TIMEOUT_MS = 2500;

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Numeric semver compare (prerelease tags ignored). >0 if a is newer than b.
export function compareSemver(a, b) {
  const pa = String(a).split('-')[0].split('.').map(Number);
  const pb = String(b).split('-')[0].split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

// How this copy of axecap is installed, which decides the update command.
//   clone — a git checkout (dev repo, or the install-cli.sh alias/symlink)
//   npx   — the npx cache (MCP clients registered with `npx -y @icjia/axecap`)
//   npm   — a regular npm install (global or in a project)
export function detectInstallMode(root = PACKAGE_ROOT, exists = fs.existsSync) {
  if (exists(path.join(root, '.git'))) return 'clone';
  if (root.split(path.sep).includes('_npx')) return 'npx';
  return 'npm';
}

export function updateCommand(mode, root = PACKAGE_ROOT) {
  switch (mode) {
    case 'clone':
      return `cd ${root} && git pull && npm install && npx playwright install chromium`;
    case 'npx':
      return `restart your MCP client; if it was registered without @latest, re-register it: claude mcp add axecap -s user -- npx -y ${PACKAGE_NAME}@latest`;
    default:
      return `npm install -g ${PACKAGE_NAME}@latest && npx playwright install chromium`;
  }
}

export function isCheckDisabled(env = process.env) {
  const v = env.AXECAP_NO_UPDATE_CHECK;
  return Boolean(v) && v !== '0' && v.toLowerCase() !== 'false';
}

export function defaultCacheFile(env = process.env, platform = process.platform) {
  let base;
  if (platform === 'win32' && env.LOCALAPPDATA) base = env.LOCALAPPDATA;
  else base = env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(base, 'axecap', 'update-check.json');
}

function readCache(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Number.isFinite(data.checkedAt) && isValidVersion(data.latest)) return data;
  } catch {
    // missing or corrupt — treat as no cache
  }
  return null;
}

function writeCache(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  } catch {
    // read-only home, sandbox, etc. — the check just runs again next time
  }
}

// Returns { current, latest, outdated, mode, command } or null when the check
// is disabled or npm can't be reached and nothing is cached.
// force: ignore the cache (used by `axecap status` / get_status).
export async function checkForUpdate({
  current,
  force = false,
  env = process.env,
  cacheFile = defaultCacheFile(env),
  now = Date.now(),
  ttl = CHECK_TTL_MS,
  fetchLatest = (name) => fetchLatestVersion(name, CHECK_TIMEOUT_MS),
  mode = detectInstallMode(),
} = {}) {
  if (isCheckDisabled(env)) return null;

  let latest = null;
  const cached = force ? null : readCache(cacheFile);
  if (cached && now - cached.checkedAt < ttl) {
    latest = cached.latest;
  } else {
    const fetched = await fetchLatest(PACKAGE_NAME);
    if (isValidVersion(fetched)) {
      latest = fetched;
      writeCache(cacheFile, { latest, checkedAt: now });
    } else if (cached) {
      latest = cached.latest; // offline: fall back to the stale cache
    }
  }
  if (!isValidVersion(latest) || !isValidVersion(current)) return null;

  const outdated = compareSemver(latest, current) > 0;
  return { current, latest, outdated, mode, command: updateCommand(mode) };
}

// One-line notice for audit output; empty unless a newer version exists.
export function updateNotice(info) {
  if (!info || !info.outdated) return '';
  return `ℹ axecap v${info.latest} is available (this is v${info.current}). Update: ${info.command}`;
}

// Status line, e.g. "(latest)" or "(latest: v0.6.0 — update: …)".
export function statusNote(info) {
  if (!info) return '(update check unavailable)';
  if (!info.outdated) return '(latest)';
  return `(latest: v${info.latest} — update: ${info.command})`;
}
