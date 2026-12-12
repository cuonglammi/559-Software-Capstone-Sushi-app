// Accessibility and responsive tests ACC-01 to ACC-04 (Milestone 4 testing plan).
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const { SERVER, KITCHEN, loginViaUi, openSession, placeOrder, hasNoHorizontalScroll } = require('./helpers');

const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function expectNoAxeViolations(page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length} element(s))`);
  expect(summary).toEqual([]);
}

let tableSessionId;

test.beforeAll(async ({ baseURL }) => {
  const session = await openSession(baseURL, 1, { customers: 2 });
  tableSessionId = session.sessionId;
  await placeOrder(baseURL, tableSessionId, [{ name: 'Tuna Nigiri', quantity: 2, notes: 'Light rice' }]);
});

test.describe('ACC-01 axe-core WCAG 2.1 AA audit, including contrast (NFR-7)', () => {
  test('login page', async ({ page }) => {
    await page.goto('/login.html');
    await expectNoAxeViolations(page);
  });

  test('customer menu', async ({ page }) => {
    await page.goto('/t/1');
    await expect(page.locator('.menu-item').first()).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('cart dialog', async ({ page }) => {
    await page.goto('/t/1');
    await page.locator('.menu-item', { hasText: 'Edamame' }).getByRole('button', { name: 'Add to cart' }).click();
    await page.getByRole('button', { name: 'Review cart' }).click();
    await expect(page.locator('#cart-dialog')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('server dashboard', async ({ page }) => {
    await loginViaUi(page, SERVER);
    await expect(page.locator('.card', { hasText: 'Table 1' }).first()).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('kitchen queue', async ({ page }) => {
    await loginViaUi(page, KITCHEN);
    await expect(page.locator('.order-card').first()).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('menu management', async ({ page }) => {
    await loginViaUi(page, SERVER);
    await expect(page).toHaveURL(/dashboard\.html/);
    await page.goto('/menu-admin.html');
    await expect(page.locator('tr[data-item-id]').first()).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('profile page', async ({ page }) => {
    await loginViaUi(page, SERVER);
    await expect(page).toHaveURL(/dashboard\.html/);
    await page.goto('/profile.html');
    await expect(page.getByLabel('Full name')).not.toHaveValue('');
    await expectNoAxeViolations(page);
  });
});

test.describe('ACC-02 text resized to 200% (NFR-8)', () => {
  async function zoomText(page) {
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  }

  test('customer menu and cart stay usable', async ({ page }) => {
    await page.goto('/t/1');
    await expect(page.locator('.menu-item').first()).toBeVisible();
    await zoomText(page);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    await page.getByLabel('Search the menu').fill('green tea');
    const tea = page.locator('.menu-item', { hasText: 'Green Tea' });
    await tea.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.locator('#cart-summary')).toContainText('1 item');

    await page.getByRole('button', { name: 'Review cart' }).click();
    const dialog = page.locator('#cart-dialog');
    await expect(dialog.getByRole('button', { name: 'Submit order' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Remove' })).toBeVisible();
  });
});

test.describe('ACC-03 responsive layouts (NFR-9)', () => {
  const viewports = [
    { name: 'phone 320px', width: 320, height: 640 },
    { name: 'tablet portrait', width: 768, height: 1024 },
    { name: 'tablet landscape', width: 1024, height: 768 },
  ];

  for (const vp of viewports) {
    test(`core screens fit at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      await page.goto('/login.html');
      expect(await hasNoHorizontalScroll(page)).toBe(true);
      await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();

      await page.goto('/t/1');
      await expect(page.locator('.menu-item').first()).toBeVisible();
      expect(await hasNoHorizontalScroll(page)).toBe(true);
      await expect(page.getByRole('button', { name: 'Review cart' })).toBeVisible();

      await loginViaUi(page, SERVER);
      await expect(page.getByRole('button', { name: 'Open session' })).toBeVisible();
      await expect(page.locator('.card', { hasText: 'Table 1' }).first()).toBeVisible();
      expect(await hasNoHorizontalScroll(page)).toBe(true);

      await page.goto('/menu-admin.html');
      await expect(page.locator('tr[data-item-id]').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add item' })).toBeVisible();
      expect(await hasNoHorizontalScroll(page)).toBe(true);

      await loginViaUi(page, KITCHEN);
      await expect(page.locator('.order-card').first()).toBeVisible();
      expect(await hasNoHorizontalScroll(page)).toBe(true);
    });
  }
});

test.describe('ACC-04 keyboard-only use and visible focus (NFR-8, NFR-9)', () => {
  async function tabTo(page, accessibleName, maxPresses = 30) {
    for (let i = 0; i < maxPresses; i++) {
      await page.keyboard.press('Tab');
      const name = await page.evaluate(() => {
        const el = document.activeElement;
        return el ? (el.getAttribute('aria-label') || el.textContent || '').trim() : '';
      });
      if (name === accessibleName) return;
    }
    throw new Error(`Could not reach "${accessibleName}" with the Tab key`);
  }

  async function focusOutline(page) {
    return page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  }

  test('staff can log in with the keyboard only', async ({ page }) => {
    await page.goto('/login.html');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Username')).toBeFocused();
    expect(await focusOutline(page)).not.toBe('none');
    await page.keyboard.type(SERVER.username);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Password')).toBeFocused();
    await page.keyboard.type(SERVER.password);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/dashboard\.html/);
  });

  test('customers can add to cart and submit with the keyboard only', async ({ page }) => {
    await page.goto('/t/1');
    await expect(page.locator('.menu-item').first()).toBeVisible();

    await tabTo(page, 'Add to cart');
    expect(await focusOutline(page)).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('Added 1 × Edamame');

    await tabTo(page, 'Review cart', 200);
    await page.keyboard.press('Enter');
    await expect(page.locator('#cart-dialog')).toBeVisible();
    expect(await page.evaluate(() => document.getElementById('cart-dialog').contains(document.activeElement))).toBe(true);
    await tabTo(page, 'Submit order');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('sent to the kitchen');
  });
});
