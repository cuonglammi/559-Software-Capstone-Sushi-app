// Browser-level security tests SEC-01 and SEC-02 (Milestone 4 testing plan).
const { test, expect } = require('@playwright/test');
const { KITCHEN, loginViaUi, openSession, placeOrder } = require('./helpers');

const SCRIPT_PAYLOAD = '<script>alert("x")</script>';
const IMG_PAYLOAD = '<img src=x onerror=alert(1)>';

test.describe('SEC-02 XSS resistance (NFR-4, FR-D5)', () => {
  test('script payloads in order notes render as text in customer and kitchen views', async ({ page, baseURL }) => {
    const dialogs = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      d.dismiss();
    });

    const session = await openSession(baseURL, 6, { customers: 2 });
    await page.goto('/t/6');

    // Enter the payload through the real customer UI.
    const item = page.locator('.menu-item', { hasText: 'Gyoza' });
    await item.getByLabel('Notes for Gyoza').fill(SCRIPT_PAYLOAD);
    await item.getByRole('button', { name: 'Add to cart' }).click();
    await page.getByRole('button', { name: 'Submit order', exact: true }).first().click();
    await expect(page.getByRole('alert')).toContainText('sent to the kitchen');
    const uiOrderId = (await page.getByRole('alert').textContent()).match(/Order #(\d+)/)[1];
    const { orderId: apiOrderId } = await placeOrder(baseURL, session.sessionId, [{ name: 'Edamame', notes: IMG_PAYLOAD }]);

    await page.getByRole('button', { name: 'My orders' }).click();
    await expect(page.getByText(`Note: ${SCRIPT_PAYLOAD}`)).toBeVisible();
    await expect(page.getByText(`Note: ${IMG_PAYLOAD}`)).toBeVisible();
    await expect(page.locator('#orders script, #orders img')).toHaveCount(0);

    await loginViaUi(page, KITCHEN);
    const kitchenCard = (id) => page.locator('.order-card', { hasText: `Order #${id} — Table 6` });
    await expect(kitchenCard(uiOrderId).getByText(`Note: ${SCRIPT_PAYLOAD}`)).toBeVisible();
    await expect(kitchenCard(apiOrderId).getByText(`Note: ${IMG_PAYLOAD}`)).toBeVisible();
    await expect(page.locator('#queue script, #queue img')).toHaveCount(0);

    expect(dialogs).toEqual([]);
  });

  test('pages are served with a Content Security Policy that blocks inline scripts', async ({ page }) => {
    const response = await page.goto('/t/1');
    const csp = response.headers()['content-security-policy'];
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('unsafe-inline');
  });
});

test.describe('SEC-01 SQL injection through the UI (NFR-2, NFR-1)', () => {
  test('injection in the login form does not bypass authentication', async ({ page }) => {
    await loginViaUi(page, { username: "' OR 1=1 --", password: "' OR '1'='1" });
    await expect(page.getByRole('alert')).toHaveText('Invalid username or password.');
    await expect(page).toHaveURL(/login\.html/);
  });

  test('injection in the menu search is treated as text', async ({ page, baseURL }) => {
    await openSession(baseURL, 8, { customers: 2 });
    await page.goto('/t/8');
    await page.getByLabel('Search the menu').fill("' OR 1=1 --");
    await expect(page.getByText('No menu items match your search.')).toBeVisible();
  });
});
