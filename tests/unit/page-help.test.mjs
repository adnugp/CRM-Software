// Unit tests for choosing the "How this page works" guide for a page.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { helpTopicFor } from '../../src/config/page-help.ts';

test('every sidebar tab has a guide for staff', () => {
  for (const path of ['/', '/deals', '/companies', '/contacts', '/projects', '/tenders', '/registrations',
    '/files', '/payments', '/partners', '/employees', '/settings', '/platform']) {
    const topic = helpTopicFor(path, 'user');
    assert.ok(topic, `no guide for ${path}`);
    assert.ok(topic.steps.length >= 2 && topic.steps.length <= 5, `${path} should have 2-5 steps`);
  }
});

test('the dashboard guide also covers /dashboard and a trailing slash', () => {
  assert.equal(helpTopicFor('/dashboard', 'admin').id, 'dashboard');
  assert.equal(helpTopicFor('/projects/', 'admin').id, 'projects');
});

test('a project page has its own guide; deeper paths do not match it', () => {
  assert.equal(helpTopicFor('/projects/abc123', 'manager').id, 'project-page');
  assert.equal(helpTopicFor('/projects/abc/extra', 'manager'), null);
});

test('clients get their own version, and none where a page is staff-only', () => {
  assert.equal(helpTopicFor('/projects', 'client').id, 'projects-client');
  assert.equal(helpTopicFor('/', 'client').id, 'dashboard-client');
  assert.equal(helpTopicFor('/deals', 'client'), null);
});

test('pages without a guide return null', () => {
  assert.equal(helpTopicFor('/signup', 'admin'), null);
  assert.equal(helpTopicFor('/deals/d1', 'admin'), null);
});

test('guide ids are unique, so "seen" is remembered per page', () => {
  const ids = ['/', '/deals', '/companies', '/contacts', '/projects', '/projects/x', '/tenders', '/registrations',
    '/files', '/payments', '/partners', '/employees', '/settings', '/platform']
    .flatMap((p) => [helpTopicFor(p, 'admin'), helpTopicFor(p, 'client')])
    .filter(Boolean)
    .map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
});
