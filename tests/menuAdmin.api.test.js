// API tests for staff menu CRUD: login required, create/read/update/delete,
// and changes visible on the customer menu.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';
import fs from 'fs';

const require = createRequire(import.meta.url);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sushi-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.db');
const app = require('../server');

let server;
let base;
let cookie = '';

async function call(method, url, body, { auth = true } = {}) {
  const res = await fetch(base + url, {
    method,
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(auth && cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, data, headers: res.headers };
}

beforeAll(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const res = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'server01', password: 'Srvr@123' }),
  });
  cookie = res.headers.get('set-cookie').split(';')[0];
});

afterAll(() => {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('staff menu CRUD API', () => {
  it('blocks the editor page and API without login', async () => {
    const page = await call('GET', '/menu-admin', null, { auth: false });
    expect(page.status).toBe(302);
    expect(page.headers.get('location')).toMatch(/login/);
    expect((await call('GET', '/api/staff/menu', null, { auth: false })).status).toBe(401);
    expect((await call('POST', '/api/staff/menu', { name: 'X' }, { auth: false })).status).toBe(401);
  });

  it('serves the editor page to logged-in staff', async () => {
    const page = await call('GET', '/menu-admin');
    expect(page.status).toBe(200);
  });

  it('creates, reads, updates and deletes an item, and the guest menu follows', async () => {
    const cats = (await call('GET', '/api/staff/categories')).data;
    const rolls = cats.find((c) => c.name === 'Rolls');

    // Create
    const created = await call('POST', '/api/staff/menu', {
      name: 'Rainbow Roll', categoryId: rolls.categoryId, price: 13.5, code: 'R5',
      description: 'Assorted fish over a California roll',
    });
    expect(created.status).toBe(201);
    const id = created.data.menuItemId;
    expect(created.data).toMatchObject({ name: 'Rainbow Roll', category: 'Rolls', isAvailable: true });

    // Read
    expect((await call('GET', `/api/staff/menu/${id}`)).data.name).toBe('Rainbow Roll');
    const guest = (await call('GET', '/api/menu', null, { auth: false })).data;
    expect(guest.items.some((i) => i.menuItemId === id)).toBe(true);

    // Update
    const updated = await call('PUT', `/api/staff/menu/${id}`, {
      name: 'Rainbow Roll Deluxe', categoryId: rolls.categoryId, price: 15, isAvailable: false,
    });
    expect(updated.status).toBe(200);
    expect(updated.data).toMatchObject({ name: 'Rainbow Roll Deluxe', price: 15, isAvailable: false });
    const guestAfterUpdate = (await call('GET', '/api/menu', null, { auth: false })).data;
    expect(guestAfterUpdate.items.find((i) => i.menuItemId === id)).toMatchObject({ name: 'Rainbow Roll Deluxe', isAvailable: 0 });

    // Delete
    expect((await call('DELETE', `/api/staff/menu/${id}`)).status).toBe(200);
    expect((await call('GET', `/api/staff/menu/${id}`)).status).toBe(404);
    expect((await call('DELETE', `/api/staff/menu/${id}`)).status).toBe(404);
    const guestAfterDelete = (await call('GET', '/api/menu', null, { auth: false })).data;
    expect(guestAfterDelete.items.some((i) => i.menuItemId === id)).toBe(false);
  });

  it('rejects invalid input with a clear message', async () => {
    const bad = await call('POST', '/api/staff/menu', { name: '', price: -2, categoryId: 999 });
    expect(bad.status).toBe(400);
    expect(bad.data.error).toMatch(/Name is required/);
    const badCat = await call('POST', '/api/staff/menu', { name: 'Test', price: 2, categoryId: 999 });
    expect(badCat.status).toBe(400);
    expect(badCat.data.error).toMatch(/category/);
  });

  it('keeps past order totals when a price changes', async () => {
    const cats = (await call('GET', '/api/staff/categories')).data;
    const { data: item } = await call('POST', '/api/staff/menu', { name: 'Price Test', categoryId: cats[0].categoryId, price: 6.99 });
    const opened = await call('POST', '/api/sessions', { tableNumber: 3, customers: 2, ayce: false });
    const order = await call('POST', '/api/orders', {
      sessionId: opened.data.sessionId, items: [{ menuItemId: item.menuItemId, quantity: 2 }],
    }, { auth: false });
    expect(order.status).toBe(201);
    await call('PUT', `/api/staff/menu/${item.menuItemId}`, { name: 'Price Test', categoryId: cats[0].categoryId, price: 10 });
    const sessions = (await call('GET', '/api/sessions?active=true')).data;
    const s = sessions.find((x) => x.sessionId === opened.data.sessionId);
    expect(s.orders[0].total).toBe(13.98);
    const guestOrders = (await call('GET', `/api/sessions/${opened.data.sessionId}/orders`, null, { auth: false })).data;
    expect(guestOrders[0].items[0].price).toBe(6.99);
  });

  it('keeps deleted items out of new orders', async () => {
    const cats = (await call('GET', '/api/staff/categories')).data;
    const { data: item } = await call('POST', '/api/staff/menu', { name: 'Temp', categoryId: cats[0].categoryId, price: 1 });
    await call('DELETE', `/api/staff/menu/${item.menuItemId}`);
    const opened = await call('POST', '/api/sessions', { tableNumber: 12, customers: 2, ayce: false });
    expect(opened.status).toBe(201);
    const order = await call('POST', '/api/orders', {
      sessionId: opened.data.sessionId, items: [{ menuItemId: item.menuItemId, quantity: 1 }],
    }, { auth: false });
    expect(order.status).toBe(400);
  });
});
