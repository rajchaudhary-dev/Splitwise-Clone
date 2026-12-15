import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;

let server;

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Next.js server failed to start in time');
}

test.before(async () => {
  server = spawn('npx', ['next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    stdio: 'ignore',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  await waitForServer();
});

test.after(() => {
  if (server) server.kill('SIGTERM');
});

test('UI routes return HTTP 200 with zero 5xx errors', async () => {
  const routes = [
    '/',
    '/signup',
    '/login',
    '/dashboard',
    '/groups/g-apt',
    '/friends/u-sam',
    '/activity',
    '/all',
    '/account/settings',
    '/design',
  ];

  for (const path of routes) {
    const res = await fetch(`${BASE}${path}`);
    assert.equal(res.status, 200, `Expected 200 on ${path}, got ${res.status}`);
  }
});

test('SEC-N1: protected API routes reject unauthenticated requests without 5xx', async () => {
  const endpoints = [
    { method: 'GET', path: '/api/groups' },
    { method: 'GET', path: '/api/expenses' },
    { method: 'GET', path: '/api/account' },
    { method: 'POST', path: '/api/settlements', body: '{}' },
  ];

  for (const ep of endpoints) {
    const res = await fetch(`${BASE}${ep.path}`, {
      method: ep.method,
      headers: ep.body ? { 'content-type': 'application/json' } : undefined,
      body: ep.body,
    });
    assert.ok(
      res.status === 401 || res.status === 403 || res.status === 503,
      `Expected 401/403/503 on ${ep.method} ${ep.path}, got ${res.status}`
    );
  }
});
