// Role access tests (FR-A1): each staff interface and its API is only open to
// the role it belongs to, and logged-out visitors are sent to the login page.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';

const require = createRequire(import.meta.url);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sushi-access-'));
process.env.DB_PATH = path.join(tmpDir, 'test.db');

let server;
let base;

beforeAll(async () => {
  const app = require('../../server.js');
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

// Minimal cookie-keeping client.
function client() {
  let cookie = '';
  return async (urlPath, { method = 'GET', body } = {}) => {
    const res = await fetch(base + urlPath, {
      method,
      redirect: 'manual',
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return res;
  };
}

async function loggedIn(username, password) {
  const req = client();
  const res = await req('/api/auth/login', { method: 'POST', body: { username, password } });
  expect(res.status).toBe(200);
  return req;
}

describe('logged-out visitors', () => {
  const req = client();

  it.each(['/kitchen.html', '/dashboard.html', '/menu-admin.html', '/profile.html'])(
    'are redirected from %s to the login page',
    async (page) => {
      const res = await req(page);
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe('/login.html');
    }
  );

  it.each(['/%6bitchen.html', '/%64ashboard.html', '/%70rofile.html', '/%6denu-admin.html'])(
    'cannot get a staff page through the encoded path %s',
    async (page) => {
      const res = await req(page);
      expect(res.status).not.toBe(200);
      expect(await res.text()).not.toMatch(/Kitchen Queue|Server Dashboard|My Profile|Menu management/i);
    }
  );

  it('cannot read the kitchen queue or change an order', async () => {
    expect((await req('/api/kitchen/queue')).status).toBe(401);
    const res = await req('/api/orders/1/status', { method: 'PATCH', body: { status: 'Completed' } });
    expect(res.status).toBe(401);
  });

  it('cannot read tables or sessions', async () => {
    expect((await req('/api/tables')).status).toBe(401);
    expect((await req('/api/sessions')).status).toBe(401);
  });

  it('can still open the login page and the customer menu', async () => {
    expect((await req('/login.html')).status).toBe(200);
    expect((await req('/t/12')).status).toBe(200);
    expect((await req('/api/menu')).status).toBe(200);
  });
});

describe('servers', () => {
  let req;
  beforeAll(async () => {
    req = await loggedIn('server01', 'Srvr@123');
  });

  it('are sent from the kitchen page to their own dashboard', async () => {
    const res = await req('/kitchen.html');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/dashboard.html');
  });

  it('cannot read the kitchen queue or change an order', async () => {
    expect((await req('/api/kitchen/queue')).status).toBe(403);
    const res = await req('/api/orders/1/status', { method: 'PATCH', body: { status: 'Completed' } });
    expect(res.status).toBe(403);
  });

  it('can use their dashboard, tables, sessions and profile', async () => {
    expect((await req('/dashboard.html')).status).toBe(200);
    expect((await req('/menu-admin.html')).status).toBe(200);
    expect((await req('/profile.html')).status).toBe(200);
    expect((await req('/api/tables')).status).toBe(200);
    expect((await req('/api/sessions')).status).toBe(200);
  });
});

describe('kitchen staff', () => {
  let req;
  beforeAll(async () => {
    req = await loggedIn('kitchen01', 'Kitch3n@123');
  });

  it.each(['/dashboard.html', '/menu-admin.html'])('are sent from %s to the kitchen page', async (page) => {
    const res = await req(page);
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/kitchen.html');
  });

  it('cannot read tables or sessions, or open and close sessions', async () => {
    expect((await req('/api/tables')).status).toBe(403);
    expect((await req('/api/sessions')).status).toBe(403);
    const open = await req('/api/sessions', { method: 'POST', body: { tableNumber: 1, customers: 2 } });
    expect(open.status).toBe(403);
    expect((await req('/api/sessions/1/close', { method: 'PATCH' })).status).toBe(403);
  });

  it('can use the kitchen page, queue and profile', async () => {
    const page = await req('/kitchen.html');
    expect(page.status).toBe(200);
    expect(page.headers.get('cache-control')).toBe('no-store');
    expect((await req('/profile.html')).status).toBe(200);
    expect((await req('/api/kitchen/queue')).status).toBe(200);
  });
});

describe('full order flow still works with roles in place', () => {
  it('server opens a session, customer orders, kitchen completes it', async () => {
    const server = await loggedIn('server01', 'Srvr@123');
    const kitchen = await loggedIn('kitchen01', 'Kitch3n@123');
    const customer = client();

    const opened = await server('/api/sessions', { method: 'POST', body: { tableNumber: 12, customers: 2 } });
    expect(opened.status).toBe(201);
    const { sessionId } = await opened.json();

    const menu = await (await customer('/api/menu')).json();
    const item = menu.items.find((i) => i.isAvailable);
    const ordered = await customer('/api/orders', {
      method: 'POST',
      body: { sessionId, items: [{ menuItemId: item.menuItemId, quantity: 1 }] },
    });
    expect(ordered.status).toBe(201);
    const { orderId } = await ordered.json();

    const queue = await (await kitchen('/api/kitchen/queue')).json();
    expect(queue.map((o) => o.orderId)).toContain(orderId);

    for (const status of ['In Progress', 'Completed']) {
      const res = await kitchen(`/api/orders/${orderId}/status`, { method: 'PATCH', body: { status } });
      expect(res.status).toBe(200);
    }
  });
});
