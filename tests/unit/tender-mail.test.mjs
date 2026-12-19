// Unit tests for the tender email rules and text (functions/src/mail-logic.ts).
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assignedMail, canEmail, formatClosingDate, isDocId, sendToEach, newAssignees, reminderMail, reminderStage,
  sendOnce, todayInDubai, uploadSummaryMail,
} from '../../functions/src/mail-logic.ts';

const APP = 'https://crm-gpt-2026.web.app';

test('newAssignees: who has just been given the tender', () => {
  assert.deepEqual(newAssignees(null, { assignedTo: 'a', assignedTo2: 'b' }), ['a', 'b']);
  assert.deepEqual(newAssignees(null, { assignedTo: 'a', fromUpload: true }), []);
  assert.deepEqual(newAssignees({ assignedTo: 'a' }, { assignedTo: 'a' }), []);
  assert.deepEqual(newAssignees({ assignedTo: 'a', assignedTo2: 'b' }, { assignedTo: 'b', assignedTo2: 'a' }), []);
  assert.deepEqual(newAssignees(null, { assignedTo: 'a', assignedTo2: 'a' }), ['a']);
  assert.deepEqual(newAssignees({ assignedTo: 'a' }, { assignedTo: 'c' }), ['c']);
  assert.deepEqual(newAssignees({ assignedTo: 'e1' }, { assignedTo: 'u1', mergedFrom: 'e1' }), []);
  assert.deepEqual(newAssignees({ assignedTo: 'u1', mergedFrom: 'e1' }, { assignedTo: 'c', mergedFrom: 'e1' }), ['c']);
  assert.deepEqual(newAssignees({ assignedTo: 'a' }, null), []);
  assert.deepEqual(newAssignees({ assignedTo: 'a', fromUpload: true }, { assignedTo: 'c', fromUpload: true }), ['c']);
  assert.deepEqual(newAssignees(null, { assignedTo: '', assignedTo2: '' }), []);
});

test('todayInDubai uses the Dubai calendar day', () => {
  assert.equal(todayInDubai(new Date('2026-12-14T21:30:00Z')), '2026-12-15');
  assert.equal(todayInDubai(new Date('2026-12-14T19:59:00Z')), '2026-12-14');
});

test('reminderStage: exactly 7, 3 or 1 days before a running tender closes', () => {
  const t = '2026-12-14';
  const run = deadline => reminderStage({ status: 'running', deadline }, t);
  assert.equal(run('2026-12-21'), 7);
  assert.equal(run('2026-12-17'), 3);
  assert.equal(run('2026-12-15'), 1);
  assert.equal(run('2026-12-16'), null);
  assert.equal(run('2026-12-14'), null);
  assert.equal(run(''), null);
  assert.equal(reminderStage({ status: 'submitted', deadline: '2026-12-21' }, t), null);
  assert.equal(reminderStage({ status: 'running' }, t), null);
});

test('formatClosingDate', () => {
  assert.equal(formatClosingDate('2026-12-24'), 'Thu 24 Dec 2026');
  assert.equal(formatClosingDate(''), '—');
});

const tender = { id: 't1', name: 'Portal <b>build</b>', rfqCode: 'BPM006449', company: 'DHA', portal: 'eSupply', deadline: '2026-12-24', status: 'running', assignedToName: 'Mohamed Adnan', assignedTo2Name: 'Riyadul Aslam' };

test('assignedMail', () => {
  const m = assignedMail(tender, 'Mohamed Adnan', APP);
  assert.equal(m.subject, 'Tender assigned to you: Portal <b>build</b>');
  for (const part of ['BPM006449', 'DHA', 'Thu 24 Dec 2026', `${APP}/tenders?tender=t1`]) assert.ok(m.text.includes(part), part);
  assert.ok(m.html.includes('Portal &lt;b&gt;build&lt;/b&gt;'));
  assert.ok(!m.html.includes('<b>build'));
});

test('reminderMail subjects', () => {
  assert.equal(reminderMail(tender, 'A', 7, APP).subject, 'Tender closes in 7 days: Portal <b>build</b>');
  assert.equal(reminderMail(tender, 'A', 3, APP).subject, 'Tender closes in 3 days: Portal <b>build</b>');
  assert.equal(reminderMail(tender, 'A', 1, APP).subject, 'Tender closes tomorrow: Portal <b>build</b>');
  assert.ok(reminderMail(tender, 'A', 1, APP).text.includes(`${APP}/tenders?tender=t1`));
});

test('uploadSummaryMail lists tenders, closest closing date first', () => {
  assert.equal(uploadSummaryMail([tender], 'A', APP).subject, 'Tender assigned to you: Portal <b>build</b>');
  const m = uploadSummaryMail([
    { id: 'x', name: 'Later', deadline: '2027-01-10' },
    { id: 'y', name: 'NoDate', deadline: '' },
    { id: 'z', name: 'Sooner', deadline: '2026-12-20' },
  ], 'A', APP);
  assert.equal(m.subject, '3 tenders assigned to you');
  const at = n => m.text.indexOf(n);
  assert.ok(at('Sooner') < at('Later') && at('Later') < at('NoDate'));
  assert.ok(m.text.includes(`${APP}/tenders`));
});

test('sendOnce sends only when the claim succeeds', async () => {
  let sent = 0;
  assert.equal(await sendOnce(async () => true, async () => { sent++; }, 'id'), 'sent');
  assert.equal(await sendOnce(async () => false, async () => { sent++; }, 'id'), 'skipped');
  assert.equal(sent, 1);
  await assert.rejects(sendOnce(async () => true, async () => { throw new Error('smtp down'); }, 'id'), /smtp down/);
  let released = '';
  await assert.rejects(sendOnce(async () => true, async () => { throw new Error('smtp down'); }, 'id2', async id => { released = id; }), /smtp down/);
  assert.equal(released, 'id2');
});

test('canEmail: only people still in this workspace', () => {
  assert.equal(canEmail({ status: 'active' }, undefined, 'ws1'), true); // hand-added employee
  assert.equal(canEmail({ status: 'inactive' }, undefined, 'ws1'), false);
  assert.equal(canEmail(undefined, { workspaceId: 'ws1' }, 'ws1'), true);
  assert.equal(canEmail({ status: 'active', userId: 'u1' }, { workspaceId: 'ws1' }, 'ws1'), true);
  assert.equal(canEmail({ status: 'active', userId: 'u1' }, { workspaceId: 'ws2' }, 'ws1'), false); // moved company
  assert.equal(canEmail({ status: 'active', userId: 'u1' }, undefined, 'ws1'), false); // login removed
  assert.equal(canEmail(undefined, undefined, 'ws1'), false);
});

test('sendToEach tries everyone, then reports failures', async () => {
  const done = [];
  await assert.rejects(
    sendToEach(['a', 'bad', 'c'], async p => { if (p === 'bad') throw new Error('rejected'); done.push(p); }),
    /rejected/,
  );
  assert.deepEqual(done, ['a', 'c']);
  await sendToEach(['x'], async p => { done.push(p); });
  assert.deepEqual(done, ['a', 'c', 'x']);
});

test('isDocId accepts only plain record ids', () => {
  for (const ok of ['emp-reg-1', 'z7Ku5QXwdK6XUeJDPczjblEIqybR', 'tnd_1']) assert.equal(isDocId(ok), true, ok);
  for (const bad of ['', 'a/b', '../x', '..', '.', 'x y', '__x__', 'a'.repeat(200), undefined, 5]) assert.equal(isDocId(bad), false, String(bad));
});

test('newAssignees ignores malformed ids', () => {
  assert.deepEqual(newAssignees(null, { assignedTo: 'a/b', assignedTo2: 'ok' }), ['ok']);
});

test('emails show the tender status in plain words', () => {
  const t = { id: 't1', name: 'Solar canopy', deadline: '2026-12-20', status: 'to-be-evaluated' };
  const mail = assignedMail(t, 'Priya', APP);
  assert.match(mail.text, /^Status: To be evaluated$/m);
  assert.match(mail.html, />Status<.*>To be evaluated</s);
  assert.match(reminderMail({ ...t, status: 'running' }, 'Priya', 3, APP).text, /^Status: Running$/m);
  assert.match(assignedMail({ ...t, status: undefined }, 'Priya', APP).text, /^Status: —$/m);
});

test('a status that names a built-in property is treated as unknown', () => {
  for (const status of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const mail = assignedMail({ id: 't1', name: 'X', status }, 'Priya', APP);
    assert.match(mail.text, /^Status: —$/m, status);
  }
});

test('an assignment email shows a running tender past its closing date as Closed', () => {
  const t = { id: 't1', name: 'Old works', deadline: '2026-12-10', status: 'running' };
  assert.match(assignedMail(t, 'Priya', APP, '2026-12-19').text, /^Status: Closed$/m);
  assert.match(assignedMail({ ...t, deadline: '2026-12-19' }, 'Priya', APP, '2026-12-19').text, /^Status: Running$/m);
  assert.match(assignedMail({ ...t, status: 'closed', deadline: '2027-01-01' }, 'Priya', APP, '2026-12-19').text, /^Status: Closed$/m);
});
