import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';
import { readPackageVersion, npmBinary, isValidVersion, NPM_REGISTRY } from '../src/version.js';

const require = createRequire(import.meta.url);

describe('readPackageVersion', () => {
  it('resolves an installed dependency version via Node module resolution', () => {
    // Independently resolve the real installed version to prove the function
    // walks node_modules correctly (works under npm hoisting, not just a
    // dev-repo relative path).
    const expected = require('axe-core/package.json').version;
    assert.equal(readPackageVersion('axe-core'), expected);
  });

  it('resolves playwright version too', () => {
    const expected = require('playwright/package.json').version;
    assert.equal(readPackageVersion('playwright'), expected);
  });

  it('returns "unknown" for a package that is not installed', () => {
    assert.equal(readPackageVersion('this-package-definitely-does-not-exist-xyz'), 'unknown');
  });
});

describe('npmBinary', () => {
  it('uses npm.cmd on Windows (execFile has no shell)', () => {
    assert.equal(npmBinary('win32'), 'npm.cmd');
  });

  it('uses npm on macOS and Linux', () => {
    assert.equal(npmBinary('darwin'), 'npm');
    assert.equal(npmBinary('linux'), 'npm');
  });
});

describe('isValidVersion', () => {
  it('accepts whole semver strings only', () => {
    assert.equal(isValidVersion('4.14.1'), true);
    assert.equal(isValidVersion('2.0.0-beta.4'), true);
    assert.equal(isValidVersion('4.14.1 extra'), false);
    assert.equal(isValidVersion('4.14.1\nx'), false);
    assert.equal(isValidVersion('4.14'), false);
    assert.equal(isValidVersion(null), false);
  });
  it('pins the public registry', () => {
    assert.equal(NPM_REGISTRY, 'https://registry.npmjs.org/');
  });
});
