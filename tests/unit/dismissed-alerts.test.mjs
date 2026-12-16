import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { alertKey, loadDismissed, saveDismissed, alertLink } from '../../src/lib/dismissed-alerts.ts';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
};

describe('dismissed alerts', () => {
  it('a dismissed alert stays dismissed for the same person and date', () => {
    const store = memory();
    const key = alertKey('tender-t1', new Date(2026, 11, 20));
    saveDismissed(store, 'u1', new Set([key]));
    assert.ok(loadDismissed(store, 'u1').has(key));
    assert.equal(loadDismissed(store, 'u2').size, 0);
  });

  it('a new date raises the alert again', () => {
    assert.notEqual(alertKey('tender-t1', new Date(2026, 11, 20)), alertKey('tender-t1', new Date(2026, 11, 27)));
  });

  it('copes with missing or broken saved data and keeps only the newest 500', () => {
    const store = memory();
    store.setItem('dismissedAlerts:u1', '{not json');
    assert.equal(loadDismissed(store, 'u1').size, 0);
    assert.equal(loadDismissed(null, 'u1').size, 0);
    saveDismissed(store, 'u1', new Set(Array.from({ length: 600 }, (_, i) => `k${i}`)));
    const kept = loadDismissed(store, 'u1');
    assert.equal(kept.size, 500);
    assert.ok(kept.has('k599') && !kept.has('k0'));
  });

  it('each alert opens the page it is about', () => {
    assert.equal(alertLink('tender', 't1'), '/tenders?tender=t1');
    assert.equal(alertLink('project', 'p1'), '/projects/p1');
    assert.equal(alertLink('registration', 'r1'), '/registrations');
    assert.equal(alertLink('payment', 'x'), '/payments');
    assert.equal(alertLink('subscription', 'x'), '/payments');
  });
});
