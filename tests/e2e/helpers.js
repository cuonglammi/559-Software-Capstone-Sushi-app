// Shared helpers for the Playwright suites.
const { request, expect } = require('@playwright/test');

const SERVER = { username: 'server01', password: 'Srvr@123' };   // TD-01
const KITCHEN = { username: 'kitchen01', password: 'Kitch3n@123' }; // TD-02

async function loginViaUi(page, { username, password }) {
  await page.goto('/login.html');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

// API context logged in as the server, for test setup that isn't under test.
async function serverApi(baseURL) {
  const api = await request.newContext({ baseURL });
  const res = await api.post('/api/auth/login', { data: SERVER });
  expect(res.ok()).toBeTruthy();
  return api;
}

async function openSession(baseURL, tableNumber, { customers = 2, ayce = false } = {}) {
  const api = await serverApi(baseURL);
  // Close any session left on this table by an earlier test.
  const active = await (await api.get('/api/sessions')).json();
  for (const s of active.filter((x) => x.tableNumber === tableNumber)) {
    await api.patch(`/api/sessions/${s.sessionId}/close`);
  }
  const res = await api.post('/api/sessions', { data: { tableNumber, customers, ayce } });
  expect(res.status()).toBe(201);
  const session = await res.json();
  await api.dispose();
  return session;
}

async function placeOrder(baseURL, sessionId, items) {
  const api = await request.newContext({ baseURL });
  const menu = await (await api.get('/api/menu')).json();
  const idOf = (name) => menu.items.find((i) => i.name === name).menuItemId;
  const res = await api.post('/api/orders', {
    data: {
      sessionId,
      items: items.map(({ name, quantity = 1, notes }) => ({ menuItemId: idOf(name), quantity, notes })),
    },
  });
  expect(res.status()).toBe(201);
  const order = await res.json();
  await api.dispose();
  return order;
}

// True when the page can be used without scrolling sideways.
async function hasNoHorizontalScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}

module.exports = { SERVER, KITCHEN, loginViaUi, openSession, placeOrder, hasNoHorizontalScroll };
