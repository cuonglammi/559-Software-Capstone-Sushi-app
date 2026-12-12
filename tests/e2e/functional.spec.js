// Front end functional tests FE-01 to FE-05 (Milestone 4 testing plan).
const { test, expect } = require('@playwright/test');
const { SERVER, KITCHEN, loginViaUi, openSession, placeOrder } = require('./helpers');

test.describe('FE-01 Server login flow (FR-A1, NFR-1)', () => {
  test('invalid password shows a friendly error and stays on login', async ({ page }) => {
    await loginViaUi(page, { username: 'server01', password: 'WrongPass1!' }); // TD-08
    const alert = page.getByRole('alert');
    await expect(alert).toHaveText('Invalid username or password.');
    await expect(alert).not.toContainText(/error:|stack|sqlite|exception/i);
    await expect(page).toHaveURL(/login\.html/);
  });

  test('empty form is caught before submitting', async ({ page }) => {
    await page.goto('/login.html');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('alert')).toHaveText('Please enter your username and password.');
  });

  test('valid server login lands on the server dashboard', async ({ page }) => {
    await loginViaUi(page, SERVER);
    await expect(page).toHaveURL(/dashboard\.html/);
    await expect(page.getByRole('heading', { name: /Server Dashboard/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Start a table session' })).toBeVisible();
  });

  test('valid kitchen login lands on the kitchen queue', async ({ page }) => {
    await loginViaUi(page, KITCHEN);
    await expect(page).toHaveURL(/kitchen\.html/);
    await expect(page.getByRole('heading', { name: /Kitchen Queue/ })).toBeVisible();
  });

  test('staff pages send logged-out visitors back to login', async ({ page }) => {
    for (const path of ['/dashboard.html', '/kitchen.html', '/menu-admin.html', '/profile.html']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\.html$/);
    }
  });
});

test.describe('Role enforcement (FR-A1)', () => {
  test('a server cannot open the kitchen queue', async ({ page }) => {
    await loginViaUi(page, SERVER);
    await expect(page).toHaveURL(/dashboard\.html/);
    await expect(page.getByRole('link', { name: 'Kitchen queue' })).toHaveCount(0);
    await page.goto('/kitchen.html');
    await expect(page).toHaveURL(/dashboard\.html/);
  });

  test('kitchen staff cannot open server pages', async ({ page }) => {
    await loginViaUi(page, KITCHEN);
    await expect(page).toHaveURL(/kitchen\.html/);
    await expect(page.getByRole('link', { name: 'Server dashboard' })).toHaveCount(0);
    for (const path of ['/dashboard.html', '/menu-admin.html']) {
      await page.goto(path);
      await expect(page).toHaveURL(/kitchen\.html/);
    }
    await page.goto('/profile.html');
    await expect(page.getByRole('link', { name: 'Kitchen queue' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Menu management' })).toHaveCount(0);
  });
});

test.describe('FE-06 Menu management CRUD (FR-D2)', () => {
  test('create, read, update, toggle availability and delete a menu item', async ({ page, baseURL }) => {
    await openSession(baseURL, 2, { customers: 2 });
    await loginViaUi(page, SERVER);
    await expect(page).toHaveURL(/dashboard\.html/);
    await page.getByRole('link', { name: 'Menu management' }).click();
    await expect(page).toHaveURL(/menu-admin\.html/);
    const rows = page.locator('tr[data-item-id]');
    await expect(rows.first()).toBeVisible();

    // Validation: an empty form shows every problem.
    await page.getByRole('button', { name: 'Add item' }).click();
    await expect(page.getByRole('alert')).toContainText('Name is required');
    await expect(page.getByRole('alert')).toContainText('Please choose a category');

    // Create
    await page.getByLabel('Name').fill('Rainbow Roll');
    await page.getByLabel(/^Code/).fill('r5');
    await page.getByLabel('Category').selectOption({ label: 'Rolls' });
    await page.getByLabel('Price ($)').fill('13.50');
    await page.getByLabel('Description').fill('California roll topped with assorted fish');
    await page.getByRole('button', { name: 'Add item' }).click();
    await expect(page.getByRole('alert')).toHaveText('Added "Rainbow Roll" to the menu.');

    // Read: it is listed for staff and customers
    const row = rows.filter({ hasText: 'Rainbow Roll' });
    await expect(row).toContainText('R5');
    await expect(row).toContainText('$13.50');
    await expect(row).toContainText('Available');
    const customer = await page.context().newPage();
    await customer.goto('/t/2');
    await customer.getByLabel('Search the menu').fill('rainbow');
    await expect(customer.locator('.menu-item .name')).toHaveText(['R5 · Rainbow Roll']);

    // Update
    await row.getByRole('button', { name: 'Edit Rainbow Roll' }).click();
    await expect(page.getByRole('heading', { name: 'Edit: Rainbow Roll' })).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveValue('Rainbow Roll');
    await page.getByLabel('Name').fill('Rainbow Roll Deluxe');
    await page.getByLabel('Price ($)').fill('14.99');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('alert')).toHaveText('Saved changes to "Rainbow Roll Deluxe".');
    const updated = rows.filter({ hasText: 'Rainbow Roll Deluxe' });
    await expect(updated).toContainText('$14.99');
    await expect(page.getByRole('heading', { name: 'Add a menu item' })).toBeVisible();

    // Update: availability toggle, seen by the customer
    await updated.getByRole('button', { name: 'Mark unavailable: Rainbow Roll Deluxe' }).click();
    await expect(updated).toContainText('Unavailable');
    await customer.reload();
    await customer.getByLabel('Search the menu').fill('rainbow');
    await expect(customer.locator('.menu-item', { hasText: 'Rainbow Roll Deluxe' })).toContainText('Currently unavailable');

    // Delete
    page.once('dialog', (d) => d.accept());
    await updated.getByRole('button', { name: 'Delete Rainbow Roll Deluxe' }).click();
    await expect(page.getByRole('alert')).toHaveText('"Rainbow Roll Deluxe" was deleted.');
    await expect(rows.filter({ hasText: 'Rainbow Roll' })).toHaveCount(0);
    await customer.reload();
    await customer.getByLabel('Search the menu').fill('rainbow');
    await expect(customer.getByText('No menu items match your search.')).toBeVisible();
  });

  test('cancelling the delete confirmation keeps the item', async ({ page }) => {
    await loginViaUi(page, SERVER);
    await expect(page).toHaveURL(/dashboard\.html/);
    await page.goto('/menu-admin.html');
    const row = page.locator('tr[data-item-id]', { hasText: 'Edamame' });
    page.once('dialog', (d) => d.dismiss());
    await row.getByRole('button', { name: 'Delete Edamame' }).click();
    await expect(row).toBeVisible();
  });
});

test.describe('FE-02 Customer menu browsing on a tablet (FR-U1 to FR-U4, NFR-9)', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test('browse categories, search, filter and sort', async ({ page, baseURL }) => {
    await openSession(baseURL, 7, { customers: 2 });
    await page.goto('/t/7');

    for (const category of ['Appetizers', 'Nigiri', 'Rolls', 'Beverages']) {
      await expect(page.getByRole('heading', { name: category, exact: true })).toBeVisible();
    }

    const names = page.locator('.menu-item .name');

    await page.getByLabel('Search the menu').fill('salmon');
    await expect(names).toHaveText(['N3 · Salmon Nigiri', 'R4 · Salmon Avocado Roll']);

    await page.getByLabel('Category').selectOption('Nigiri');
    await expect(names).toHaveText(['N3 · Salmon Nigiri']);

    await page.getByLabel('Search the menu').fill('');
    await page.getByLabel('Sort by').selectOption('priceAsc');
    await expect(names).toHaveText([
      'N2 · Ebi Nigiri',
      'N1 · Tuna Nigiri',
      'N3 · Salmon Nigiri',
      'N4 · Unagi Nigiri',
    ]);
    await expect(page.locator('.menu-item', { hasText: 'Unagi' })).toContainText('Currently unavailable');

    await page.getByLabel('Sort by').selectOption('priceDesc');
    await expect(names.first()).toHaveText('N4 · Unagi Nigiri');
  });
});

test.describe('FE-03 Cart management and order confirmation (FR-U5 to FR-U8)', () => {
  test('add, edit, remove, see running total, and submit', async ({ page, baseURL }) => {
    await openSession(baseURL, 5, { customers: 2, ayce: false }); // TD-05
    await page.goto('/t/5');

    const roll = page.locator('.menu-item', { hasText: 'California Roll' });
    await roll.getByLabel('Quantity for California Roll').fill('2');
    await roll.getByLabel('Notes for California Roll').fill('No wasabi');
    await roll.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByRole('alert')).toHaveText('Added 2 × California Roll to your cart.');

    await page.locator('.menu-item', { hasText: 'Green Tea' }).getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.locator('#cart-summary')).toHaveText('3 items · $20.48');

    // Quantity limit is enforced before anything reaches the cart.
    await roll.getByLabel('Quantity for California Roll').fill('11');
    await roll.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByRole('alert')).toHaveText('Quantity must be a whole number from 1 to 10.');

    await page.getByRole('button', { name: 'Review cart' }).click();
    const dialog = page.locator('#cart-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Total: $20.48');
    await expect(dialog).toContainText('No wasabi');

    await dialog.getByLabel('Quantity for California Roll').fill('3');
    await dialog.getByLabel('Quantity for California Roll').press('Tab');
    await expect(dialog).toContainText('Total: $29.47');

    await dialog.locator('tr', { hasText: 'Green Tea' }).getByRole('button', { name: 'Remove' }).click();
    await expect(dialog).toContainText('Total: $26.97');
    await expect(dialog).not.toContainText('Green Tea');

    await dialog.getByRole('button', { name: 'Submit order' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('alert')).toContainText('Your order has been sent to the kitchen!');
    await expect(page.locator('#cart-summary')).toHaveText('Cart is empty');

    await page.getByRole('button', { name: 'My orders' }).click();
    const order = page.locator('.order-card').first();
    await expect(order).toContainText('3 × California Roll');
    await expect(order).toContainText('Note: No wasabi');
    await expect(order).toContainText('Pending');
  });
});

test.describe('FE-04 Server table session management (FR-U9 to FR-U11)', () => {
  test('open an AYCE session, see its orders, then close it', async ({ page, baseURL }) => {
    await loginViaUi(page, SERVER);
    await expect(page).toHaveURL(/dashboard\.html/);

    await page.getByLabel('Table', { exact: true }).selectOption('12');
    await page.getByLabel('Guests').fill('4');
    await page.getByLabel('Dining mode').selectOption('true');
    await page.getByRole('button', { name: 'Open session' }).click();
    await expect(page.getByRole('alert')).toContainText('Session opened for table 12');

    const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Table 12' }) });
    await expect(card).toContainText('AYCE');
    await expect(card).toContainText('4 guests');
    await expect(card).toContainText('No orders yet.');
    await expect(page.getByLabel('Table', { exact: true }).locator('option[value="12"]')).toHaveAttribute('disabled', 'disabled');

    // A customer orders from table 12; the dashboard shows it.
    const sessionId = (await (await page.request.get('/api/table/12/session')).json()).sessionId;
    const { orderId } = await placeOrder(baseURL, sessionId, [{ name: 'Salmon Nigiri', quantity: 2 }]);
    await page.reload();
    const row = card.locator('tr', { hasText: `#${orderId}` });
    await expect(row).toContainText('Pending');
    await expect(row).toContainText('AYCE');

    page.once('dialog', (d) => d.accept());
    await card.getByRole('button', { name: 'Close session' }).click();
    await expect(page.getByRole('alert')).toHaveText('Session for table 12 closed.');
    await expect(page.getByRole('heading', { name: 'Table 12' })).toHaveCount(0);

    await page.goto('/t/12');
    await expect(page.getByRole('alert')).toContainText('No active session for this table');
  });
});

test.describe('FE-05 Kitchen queue workflow (FR-U12 to FR-U14)', () => {
  test('move an order from Pending to In Progress to Completed', async ({ page, baseURL }) => {
    const session = await openSession(baseURL, 3, { customers: 3 });
    const { orderId } = await placeOrder(baseURL, session.sessionId, [
      { name: 'Dragon Roll', quantity: 1, notes: 'Extra ginger' },
      { name: 'Miso Soup', quantity: 3 },
    ]);

    await loginViaUi(page, KITCHEN);
    const card = page.locator('.order-card', { hasText: `Order #${orderId} — Table 3` });
    await expect(card).toContainText('Pending');
    await expect(card).toContainText('1 × R3 Dragon Roll');
    await expect(card).toContainText('Note: Extra ginger');
    await expect(card).toContainText('3 × A3 Miso Soup');

    await card.getByRole('button', { name: 'Start preparing' }).click();
    await expect(card).toContainText('In Progress');
    await expect(card.getByRole('button', { name: 'Start preparing' })).toHaveCount(0);

    await card.getByRole('button', { name: 'Mark completed' }).click();
    await expect(card).toHaveCount(0);

    // The customer sees the finished order.
    await page.goto('/t/3');
    await page.getByRole('button', { name: 'My orders' }).click();
    await expect(page.locator('.order-card', { hasText: `Order #${orderId}` })).toContainText('Completed');
  });

  test('new orders appear in the queue without a manual refresh', async ({ page, baseURL }) => {
    const session = await openSession(baseURL, 4, { customers: 2 });
    await loginViaUi(page, KITCHEN);
    await expect(page).toHaveURL(/kitchen\.html/);

    const { orderId } = await placeOrder(baseURL, session.sessionId, [{ name: 'Edamame' }]);
    await expect(page.locator('.order-card', { hasText: `Order #${orderId}` })).toBeVisible({ timeout: 10000 });
  });
});
