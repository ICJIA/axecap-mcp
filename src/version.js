import { createRequire } from 'module';
import { execFile } from 'child_process';

const require = createRequire(import.meta.url);

// Resolve an installed dependency's version via Node module resolution.
// Walks node_modules from this file's location, so it works under npm
// hoisting (npx installs) — not just a dev-repo relative path.
export function readPackageVersion(spec) {
  try {
    return require(`${spec}/package.json`).version;
  } catch {
    return 'unknown';
  }
}

// execFile() spawns without a shell, so on Windows the PATH-resolved shim
// `npm` (a .cmd) is not found — the real executable is `npm.cmd`.
export function npmBinary(platform = process.platform) {
  return platform === 'win32' ? 'npm.cmd' : 'npm';
}

// Strict semver: the whole string, bounded length. Versions from npm or the
// update-check cache end up in text shown to the model (update notices), so
// anything else (trailing text, shell syntax, newlines) is rejected outright.
const SEMVER_RE = /^\d{1,6}\.\d{1,6}\.\d{1,6}(-[0-9A-Za-z.-]{1,40})?$/;
export function isValidVersion(v) {
  return typeof v === 'string' && SEMVER_RE.test(v);
}

// Always the public registry: a project or user .npmrc must not be able to
// redirect version lookups to a server that controls the reply.
export const NPM_REGISTRY = 'https://registry.npmjs.org/';

// Query npm for the latest published version of a package. Resolves to a
// semver string, or 'unknown' on any error/timeout. Never rejects.
export function fetchLatestVersion(pkgName, timeout = 5000) {
  return new Promise((resolve) => {
    execFile(npmBinary(), ['view', pkgName, 'version', `--registry=${NPM_REGISTRY}`], { timeout }, (err, stdout) => {
      const raw = err ? 'unknown' : stdout.trim();
      resolve(isValidVersion(raw) ? raw : 'unknown');
    });
  });
}
