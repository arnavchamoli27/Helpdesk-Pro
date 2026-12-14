const test = require('node:test');
const assert = require('node:assert');

test('tickets are isolated between companies', { skip: !process.env.MONGO_URI }, async (t) => {
  process.env.JWT_SECRET ||= 'test-secret';
  const mongoose = require('mongoose');
  const { start, io } = require('../src/server');
  const base = `http://localhost:${await start(0)}/api`;
  t.after(async () => { await mongoose.connection.dropDatabase(); io.close(); await mongoose.disconnect(); });
  const call = async (url, body, token) => {
    const r = await fetch(base + url, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
    return { status: r.status, data: await r.json() };
  };
  const signup = async (n) => (await call('/auth/register-org',
    { company: `${n}-${Date.now()}`, name: n, email: `${n}${Date.now()}@test.io`, password: 'password123' })).data.token;
  const a = await signup('alpha'), b = await signup('beta');
  assert.equal((await call('/tickets', { title: 'Broken', description: 'Help' }, a)).status, 201);
  assert.equal((await call('/tickets', null, a)).data.length, 1);
  assert.equal((await call('/tickets', null, b)).data.length, 0);
});
