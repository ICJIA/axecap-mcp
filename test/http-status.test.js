import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { _test, sanitizeError, httpStatusWarning } from '../src/runner.js';

const { checkHttpStatus } = _test;
const res = (status) => ({ status: () => status });

describe('checkHttpStatus', () => {
  it('returns the status for 2xx/3xx', () => {
    assert.equal(checkHttpStatus(res(200)), 200);
    assert.equal(checkHttpStatus(res(304)), 304);
  });

  it('returns null when there is no response', () => {
    assert.equal(checkHttpStatus(null), null);
  });

  it('refuses 4xx/5xx by default (e.g. a Cloudflare 403 challenge)', () => {
    for (const s of [403, 404, 500, 503]) {
      assert.throws(() => checkHttpStatus(res(s)), new RegExp(`^Error: Page returned HTTP ${s}`));
    }
  });

  it('allows 4xx/5xx when allowHttpError is set', () => {
    assert.equal(checkHttpStatus(res(404), true), 404);
  });

  it('error message survives sanitizeError', () => {
    let err;
    try { checkHttpStatus(res(403)); } catch (e) { err = e; }
    assert.match(sanitizeError(err), /^Page returned HTTP 403 — not audited/);
  });
});

describe('httpStatusWarning', () => {
  it('is empty for success and unknown statuses', () => {
    assert.equal(httpStatusWarning(200), '');
    assert.equal(httpStatusWarning(null), '');
  });

  it('warns for error statuses', () => {
    assert.match(httpStatusWarning(404), /HTTP 404/);
  });
});
