const { Schema, model } = require('mongoose');
const { PRIORITIES, STATUSES } = require('./rules');
const id = (ref) => ({ type: Schema.Types.ObjectId, ref });
const opts = { timestamps: true };

exports.Org = model('Org', new Schema({ name: { type: String, required: true }, slug: { type: String, unique: true } }, opts));
exports.User = model('User', new Schema({
  org: id('Org'), name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['Admin', 'Manager', 'Agent', 'Customer'] }
}, opts));
const ticket = new Schema({
  org: { ...id('Org'), index: true }, customer: id('User'), assignee: id('User'),
  title: { type: String, required: true, maxlength: 150 },
  description: { type: String, required: true, maxlength: 5000 },
  priority: { type: String, enum: PRIORITIES, default: 'Medium' },
  status: { type: String, enum: STATUSES, default: 'Open' },
  dueAt: Date, resolvedAt: Date, slaNotified: Boolean,
  files: [{ file: id('File'), name: String }],
  messages: [{ author: id('User'), name: String, body: { type: String, maxlength: 2000 }, at: { type: Date, default: Date.now } }]
}, opts);
exports.Ticket = model('Ticket', ticket);
exports.Audit = model('Audit', new Schema({ org: id('Org'), actor: id('User'), action: String, target: String }, opts));
exports.File = model('File', new Schema({ org: id('Org'), ticket: id('Ticket'), data: Buffer }, opts));
