const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Open', 'In Progress', 'Resolved'];
const SLA_HOURS = { Low: 72, Medium: 24, High: 8, Critical: 2 };
const dueAt = (priority, from = new Date()) => new Date(from.getTime() + SLA_HOURS[priority] * 36e5);
const breached = (t, now = new Date()) => (t.resolvedAt || now) > t.dueAt;
const canInvite = (by, role) =>
  (by === 'Admin' && ['Manager', 'Agent', 'Customer'].includes(role)) ||
  (by === 'Manager' && ['Agent', 'Customer'].includes(role));
module.exports = { PRIORITIES, STATUSES, SLA_HOURS, dueAt, breached, canInvite };
