// Unit tests for linking logins to employee records and building a project team.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignablePeople, employeeMerges, employeeSync, newEmployeeRecord, projectTeamIds, reassignTasks, swapId, tenderReassignment } from '../../src/lib/team.ts';

const people = [
  { id: 'u1', name: 'Aisha', email: 'aisha@a.test', role: 'admin' },
  { id: 'u2', name: 'Priya', email: 'priya@a.test', role: 'user' },
  { id: 'c1', name: 'Client Co', email: 'c@c.test', role: 'client' },
];

test('staff logins without a record are created; clients never', () => {
  const { create } = employeeSync(people, [{ id: 'u1', name: 'Aisha', email: 'aisha@a.test', userId: 'u1' }]);
  assert.deepEqual(create.map(p => p.id), ['u2']);
});

test('a linked record follows the login name and email', () => {
  const { update } = employeeSync(people, [
    { id: 'u1', name: 'Old Name', email: 'aisha@a.test', userId: 'u1' },
    { id: 'u2', name: 'Priya', email: 'priya@a.test', userId: 'u2' },
  ]);
  assert.deepEqual(update, [{ id: 'u1', name: 'Aisha', email: 'aisha@a.test' }]);
});

test('records added by hand are left alone', () => {
  const { create, update } = employeeSync(people, [
    { id: 'u1', name: 'Hand made', email: 'x@x.test' },
    { id: 'u2', name: 'Priya', email: 'priya@a.test', userId: 'u2' },
    { id: 'e9', name: 'Site worker', email: '' },
  ]);
  assert.deepEqual(create, []);
  assert.deepEqual(update, []);
});

test('a new record carries the login and empty HR fields', () => {
  assert.deepEqual(newEmployeeRecord({ id: 'u2', name: 'Priya', email: 'priya@a.test' }, '2026-11-20'), {
    userId: 'u2', name: 'Priya', email: 'priya@a.test', department: '', position: '', phone: '', joinDate: '2026-11-20', status: 'active',
  });
});

test('a project team is the lead, task assignees and members, each once', () => {
  assert.deepEqual(
    projectTeamIds({ assignedTo: 'u1', tasks: [{ assignedTo: 'u2' }, { assignedTo: 'u1' }, { assignedTo: '' }], teamMembers: ['e9', 'u2'] }),
    ['u1', 'u2', 'e9'],
  );
  assert.deepEqual(projectTeamIds({}), []);
});

// ---- Merging a hand-added record into the login's record ----------------

const login = { id: 'u2', userId: 'u2', name: 'Priya', email: 'Priya@A.test ', department: '', position: 'Lead', phone: '', joinDate: '2026-12-01' };
const hand = { id: 'e5', name: 'Priya K', email: 'priya@a.test', department: 'Civil', position: 'Engineer', phone: '050', joinDate: '2024-03-01' };

test('merges a hand-added record into the login with the same email', () => {
  assert.deepEqual(employeeMerges([login, hand]), [
    { fromId: 'e5', toId: 'u2', fill: { department: 'Civil', phone: '050', joinDate: '2024-03-01' } },
  ]);
});

test('never merges records with no email or no matching login', () => {
  assert.deepEqual(employeeMerges([{ ...login, email: '' }, { ...hand, email: '' }]), []);
  assert.deepEqual(employeeMerges([login, { ...hand, email: 'someone@else.test' }]), []);
  assert.deepEqual(employeeMerges([hand]), []);
});

test('one merge per login per run, smallest id first', () => {
  const merges = employeeMerges([login, { ...hand, id: 'e7' }, { ...hand, id: 'e3' }]);
  assert.deepEqual(merges.map(m => m.fromId), ['e3']);
});

test('no fill when nothing would change', () => {
  const full = { ...login, department: 'Civil', phone: '050', joinDate: '2024-03-01' };
  assert.deepEqual(employeeMerges([full, hand]), [{ fromId: 'e5', toId: 'u2', fill: {} }]);
});

test('swapId replaces without duplicates', () => {
  assert.deepEqual(swapId(['a', 'e5', 'u2'], 'e5', 'u2'), ['a', 'u2']);
  assert.deepEqual(swapId(['e5', 'a'], 'e5', 'u2'), ['u2', 'a']);
  assert.deepEqual(swapId(undefined, 'e5', 'u2'), []);
});

test('reassignTasks moves only the old id', () => {
  const tasks = [{ id: 't1', assignedTo: 'e5', name: 'Survey' }, { id: 't2', assignedTo: 'x' }, { id: 't3' }];
  assert.deepEqual(reassignTasks(tasks, 'e5', 'u2'), [
    { id: 't1', assignedTo: 'u2', name: 'Survey' }, { id: 't2', assignedTo: 'x' }, { id: 't3' },
  ]);
});

test('assignablePeople: staff logins plus active hand-added employees not yet linked', () => {
  const employees = [
    { id: 'u1', name: 'Aisha', email: 'aisha@a.test', userId: 'u1', status: 'active' },
    { id: 'e1', name: 'Daniel', email: 'daniel@a.test', status: 'active' },
    { id: 'e2', name: 'Old Hand', email: '', status: 'inactive' },
    { id: 'e3', name: 'Priya copy', email: 'PRIYA@a.test ', status: 'active' },
    { id: 'e4', name: 'Site Worker', email: '', status: 'active' },
  ];
  assert.deepEqual(assignablePeople(people, employees).map(p => p.id).sort(), ['e1', 'e4', 'u1', 'u2']);
});

test('tenderReassignment moves either assignee and nothing else', () => {
  assert.deepEqual(tenderReassignment({ assignedTo: 'e1', assignedTo2: 'x' }, 'e1', 'u9'), { assignedTo: 'u9', mergedFrom: 'e1' });
  assert.deepEqual(tenderReassignment({ assignedTo: 'x', assignedTo2: 'e1' }, 'e1', 'u9'), { assignedTo2: 'u9', mergedFrom: 'e1' });
  assert.equal(tenderReassignment({ assignedTo: 'x' }, 'e1', 'u9'), null);
});
