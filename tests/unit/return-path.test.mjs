// Unit tests for returning to the page a signed-out person was trying to open.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rememberReturnPath, takeReturnPath } from '../../src/lib/return-path.ts';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('returns to the remembered page once', () => {
  const s = memory();
  rememberReturnPath(s, '/tenders?tender=abc');
  assert.equal(takeReturnPath(s), '/tenders?tender=abc');
  assert.equal(takeReturnPath(s), '/');
});

test('ignores unsafe or pointless paths', () => {
  for (const bad of ['//evil.example', 'https://evil.example', '/login', '/', '']) {
    const s = memory();
    rememberReturnPath(s, bad);
    assert.equal(takeReturnPath(s), '/', bad);
  }
});
