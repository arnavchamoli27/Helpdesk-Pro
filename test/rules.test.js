const test = require('node:test');
const assert = require('node:assert');
const { dueAt, breached, canInvite } = require('../src/rules');
test('SLA deadline and breach', () => {
  const from = new Date('2026-01-01T00:00:00Z');
  const due = dueAt('Critical', from);
  assert.equal(due.toISOString(), '2026-01-01T02:00:00.000Z');
  assert.equal(breached({ dueAt: due }, new Date('2026-01-01T03:00:00Z')), true);
  assert.equal(breached({ dueAt: due, resolvedAt: from }), false);
});
test('invite permissions', () => {
  assert.equal(canInvite('Manager', 'Admin'), false);
  assert.equal(canInvite('Admin', 'Manager'), true);
  assert.equal(canInvite('Agent', 'Customer'), false);
});
