const path = require('path');
const http = require('http');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { Org, User, Ticket, Audit, File } = require('./models');
const { PRIORITIES, STATUSES, dueAt, breached, canInvite } = require('./rules');
const { cache, notify } = require('./jobs');

const SECRET = process.env.JWT_SECRET;
if (!SECRET || !process.env.MONGO_URI) throw new Error('Set JWT_SECRET and MONGO_URI');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.set('trust proxy', 1);
const secure = process.env.APP_URL?.startsWith('https');
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: secure ? [] : null } } }), express.json({ limit: '50kb' }), express.static(path.join(__dirname, '../client/dist')));
app.use('/api', rateLimit({ windowMs: 60000, limit: 200 }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60000, limit: 30 }));

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const fail = (status, message) => Object.assign(new Error(message), { status });
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const sign = (u) => ({ token: jwt.sign({ uid: u.id }, SECRET, { expiresIn: '1d' }), user: { id: u.id, name: u.name, role: u.role } });
const audit = (u, action, target) => Audit.create({ org: u.org, actor: u._id, action, target: String(target) });
const userFrom = async (token) => {
  const { uid } = jwt.verify(token, SECRET);
  const user = uid && await User.findById(uid);
  if (!user) throw fail(401, 'Sign in again');
  return user;
};
const auth = wrap(async (req, res, next) => {
  req.user = await userFrom((req.headers.authorization || '').replace('Bearer ', ''));
  next();
});
const allow = (...roles) => (req, res, next) => (roles.includes(req.user.role) ? next() : next(fail(403, 'Not allowed')));
const staff = allow('Admin', 'Manager', 'Agent');
const lead = allow('Admin', 'Manager');

async function createUser(data) {
  if (str(data.password).length < 8) throw fail(400, 'Password needs at least 8 characters');
  if (!/^\S+@\S+\.\S+$/.test(data.email)) throw fail(400, 'Enter a valid email');
  if (!data.name) throw fail(400, 'Enter your name');
  return User.create({ ...data, password: await bcrypt.hash(str(data.password), 12) });
}
const person = (b) => ({ name: str(b.name), email: str(b.email).toLowerCase(), password: b.password });

// Auth and tenancy
app.post('/api/auth/register-org', wrap(async (req, res) => {
  const slug = str(req.body.company).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) throw fail(400, 'Enter a company name');
  const org = await Org.create({ name: str(req.body.company), slug });
  try {
    res.status(201).json(sign(await createUser({ ...person(req.body), org: org._id, role: 'Admin' })));
  } catch (e) { await org.deleteOne(); throw e; }
}));
app.post('/api/auth/register-customer', wrap(async (req, res) => {
  const org = await Org.findOne({ slug: str(req.body.slug) });
  if (!org) throw fail(404, 'Workspace not found');
  res.status(201).json(sign(await createUser({ ...person(req.body), org: org._id, role: 'Customer' })));
}));
app.post('/api/auth/login', wrap(async (req, res) => {
  const user = await User.findOne({ email: str(req.body.email).toLowerCase() }).select('+password');
  if (!user || !await bcrypt.compare(str(req.body.password), user.password)) throw fail(401, 'Wrong email or password');
  res.json(sign(user));
}));
app.post('/api/invites', auth, lead, wrap(async (req, res) => {
  const email = str(req.body.email).toLowerCase(), role = str(req.body.role);
  if (!canInvite(req.user.role, role)) throw fail(403, 'You cannot invite that role');
  const invite = jwt.sign({ org: String(req.user.org), email, role, invite: true }, SECRET, { expiresIn: '3d' });
  if (await User.exists({ email })) throw fail(400, 'That email already has an account');
  notify(email, 'Your HelpDesk Pro invite', `${process.env.APP_URL || ''}/#invite=${invite}`);
  await audit(req.user, 'invite', `${email} as ${role}`);
  res.status(201).json({ invite });
}));
app.post('/api/auth/accept', wrap(async (req, res) => {
  const i = jwt.verify(str(req.body.invite), SECRET);
  if (!i.invite) throw fail(400, 'Not an invite');
  res.status(201).json(sign(await createUser({ ...person(req.body), email: i.email, org: i.org, role: i.role })));
}));
app.get('/api/team', auth, staff, wrap(async (req, res) => {
  res.json(await User.find({ org: req.user.org, role: { $ne: 'Customer' } }, 'name role'));
}));

// Tickets: every query is scoped to the caller's organisation
const scope = (u) => ({ org: u.org, ...(u.role === 'Customer' && { customer: u._id }) });
const find = async (req) => {
  const t = await Ticket.findOne({ _id: req.params.id, ...scope(req.user) });
  if (!t) throw fail(404, 'Ticket not found');
  return t;
};
const view = (t) => ({ ...t.toObject(), breached: breached(t) });
const changed = async (t) => {
  io.to([`staff:${t.org}`, `user:${t.customer}`]).emit('ticket', { id: t.id });
  await cache?.del(`stats:${t.org}`).catch(() => {});
};
async function pickAgent(org) {
  const agents = await User.find({ org, role: 'Agent' });
  const online = agents.filter((a) => io.sockets.adapter.rooms.has(`user:${a.id}`));
  const loads = await Promise.all((online.length ? online : agents).map(async (a) =>
    ({ a, n: await Ticket.countDocuments({ org, assignee: a._id, status: { $ne: 'Resolved' } }) })));
  return loads.sort((x, y) => x.n - y.n)[0]?.a;
}

app.get('/api/tickets', auth, wrap(async (req, res) => {
  const q = scope(req.user), { status, priority, search, sort } = req.query;
  if (STATUSES.includes(status)) q.status = status;
  if (PRIORITIES.includes(priority)) q.priority = priority;
  if (str(search)) q.title = new RegExp(str(search).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const order = sort === 'due' ? { dueAt: 1 } : { createdAt: -1 };
  res.json((await Ticket.find(q).sort(order).limit(100)).map(view));
}));
app.post('/api/tickets', auth, wrap(async (req, res) => {
  const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : 'Medium';
  const agent = await pickAgent(req.user.org);
  const t = await Ticket.create({
    org: req.user.org, customer: req.user._id, assignee: agent?._id, priority, dueAt: dueAt(priority),
    title: str(req.body.title), description: str(req.body.description)
  });
  await audit(req.user, 'ticket.create', t.id);
  if (agent) notify(agent.email, `New ticket: ${t.title}`, t.description);
  await changed(t);
  res.status(201).json(view(t));
}));
app.patch('/api/tickets/:id', auth, staff, wrap(async (req, res) => {
  const t = await find(req), { status, priority, assignee } = req.body;
  if (status !== undefined) {
    t.status = str(status);
    t.resolvedAt = t.status === 'Resolved' ? t.resolvedAt || new Date() : undefined;
  }
  if (priority !== undefined) {
    if (!PRIORITIES.includes(priority)) throw fail(400, 'Unknown priority');
    t.priority = priority;
    t.dueAt = dueAt(priority, t.createdAt);
    t.slaNotified = false;
  }
  if (assignee !== undefined) {
    const a = await User.findOne({ _id: str(assignee), org: req.user.org, role: 'Agent' });
    if (!a) throw fail(400, 'Choose an agent from your team');
    t.assignee = a._id;
  }
  await t.save();
  await audit(req.user, 'ticket.update', t.id);
  const c = await User.findById(t.customer);
  if (c) notify(c.email, `Ticket updated: ${t.title}`, `Status: ${t.status}`);
  await changed(t);
  res.json(view(t));
}));
app.post('/api/tickets/:id/messages', auth, wrap(async (req, res) => {
  const t = await find(req), body = str(req.body.body);
  if (!body) throw fail(400, 'Write a message');
  t.messages.push({ author: req.user._id, name: req.user.name, body });
  await t.save();
  await changed(t);
  res.status(201).json(view(t));
}));
app.delete('/api/tickets/:id', auth, lead, wrap(async (req, res) => {
  const t = await find(req);
  await File.deleteMany({ ticket: t._id });
  await t.deleteOne();
  await audit(req.user, 'ticket.delete', t.id);
  await changed(t);
  res.status(204).end();
}));

// Attachments (kept in MongoDB so they survive redeploys)
app.post('/api/tickets/:id/files', auth, express.raw({ type: 'application/octet-stream', limit: '2mb' }), wrap(async (req, res) => {
  const t = await find(req), name = str(req.query.name).slice(0, 100);
  if (!name || !Buffer.isBuffer(req.body) || !req.body.length) throw fail(400, 'Choose a file');
  if (t.files.length >= 5) throw fail(400, 'A ticket holds up to 5 files');
  const f = await File.create({ org: t.org, ticket: t._id, data: req.body });
  t.files.push({ file: f._id, name });
  await t.save();
  await changed(t);
  res.status(201).json(view(t));
}));
app.get('/api/tickets/:id/files/:file', auth, wrap(async (req, res) => {
  const t = await find(req);
  const f = await File.findOne({ _id: req.params.file, ticket: t._id });
  if (!f) throw fail(404, 'File not found');
  res.type('application/octet-stream').attachment().send(f.data);
}));
app.get('/api/me', auth, wrap(async (req, res) => {
  res.json(await Org.findById(req.user.org, 'name slug'));
}));

// SLA breach alerts: the atomic claim stops two instances alerting twice
async function alertBreaches() {
  let t;
  while ((t = await Ticket.findOneAndUpdate(
    { status: { $ne: 'Resolved' }, dueAt: { $lt: new Date() }, slaNotified: { $ne: true } }, { slaNotified: true }))) {
    const people = await User.find({ org: t.org, $or: [{ role: { $in: ['Admin', 'Manager'] } }, { _id: t.assignee }] });
    people.forEach((p) => notify(p.email, `SLA breached: ${t.title}`, `Priority ${t.priority}`));
    await Audit.create({ org: t.org, action: 'sla.breach', target: t.id });
    await changed(t);
  }
}

// Analytics and audit
app.get('/api/stats', auth, staff, wrap(async (req, res) => {
  const key = `stats:${req.user.org}`;
  const hit = await cache?.get(key).catch(() => null);
  if (hit) return res.json(JSON.parse(hit));
  const all = await Ticket.find({ org: req.user.org }, 'status assignee createdAt resolvedAt dueAt').lean();
  const done = all.filter((t) => t.resolvedAt);
  const count = (list, fn) => list.reduce((m, t) => { const k = fn(t); m[k] = (m[k] || 0) + 1; return m; }, {});
  const stats = {
    total: all.length, resolved: done.length, open: all.length - done.length,
    breached: all.filter((t) => breached(t)).length,
    avgHours: done.length ? +(done.reduce((s, t) => s + (t.resolvedAt - t.createdAt), 0) / done.length / 36e5).toFixed(1) : 0,
    resolvedByAgent: count(done.filter((t) => t.assignee), (t) => String(t.assignee)),
    createdByDay: count(all, (t) => t.createdAt.toISOString().slice(0, 10))
  };
  await cache?.set(key, JSON.stringify(stats), 'EX', 60).catch(() => {});
  res.json(stats);
}));
app.get('/api/audit', auth, lead, wrap(async (req, res) => {
  res.json(await Audit.find({ org: req.user.org }).sort({ createdAt: -1 }).limit(100));
}));
app.get('/health', (req, res) => res.json({ ok: true }));

app.use((e, req, res, next) => {
  const status = e.status || (e.code === 11000 ? 409 : /Validation|Cast/.test(e.name) ? 400 : /Token|JsonWeb/.test(e.name) ? 401 : 500);
  if (status === 500) console.error(e);
  res.status(status).json({ error: status === 500 ? 'Server error' : status === 409 ? 'That name or email is already taken' : e.message });
});

// Realtime: rooms come from the verified user, never from client input
io.use((socket, next) => userFrom(socket.handshake.auth.token)
  .then((u) => { socket.data.user = u; next(); }).catch(next));
const presence = async (org) => {
  const sockets = await io.in(`org:${org}`).fetchSockets();
  const agents = new Set(sockets.filter((s) => s.data.user.role === 'Agent').map((s) => s.data.user.id));
  io.to(`org:${org}`).emit('presence', agents.size);
};
io.on('connection', (s) => {
  const u = s.data.user;
  s.join([`org:${u.org}`, `user:${u.id}`]);
  if (u.role !== 'Customer') s.join(`staff:${u.org}`);
  presence(u.org);
  s.on('disconnect', () => presence(u.org));
});

const start = async (port = process.env.PORT || 5000) => {
  await mongoose.connect(process.env.MONGO_URI);
  await new Promise((done) => server.listen(port, done));
  return server.address().port;
};
module.exports = { start, io };

if (require.main === module) {
  start().then((p) => {
    console.log(`HelpDesk Pro running on ${p}`);
    setInterval(() => alertBreaches().catch(console.error), 60000);
  }).catch((e) => { console.error(e); process.exit(1); });
}
