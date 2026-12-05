import {expect, Page, test} from '@playwright/test';

const API_URL = process.env['E2E_API_URL'] ?? 'http://localhost:8080/api/v1';

/** Seeded accounts of the backend (`seed/iam-users.json`). */
const ADMIN = {email: 'admin@washtrack.com', password: 'admin123'};
const OPERATOR = {email: 'operator@washtrack.com', password: 'operator123'};
const CLIENT_ID = 4;

async function signIn(page: Page, account: {email: string; password: string}) {
  await page.goto('/sign-in');
  await page.getByRole('radio', {name: 'Laundry'}).click();
  await page.getByLabel('Email address').fill(account.email);
  await page.getByLabel('Password', {exact: true}).fill(account.password);
  await page.getByRole('button', {name: 'Sign In'}).click();
  await expect(page).toHaveURL(/\/home$/);
}

/** Fails the test when any call to the backend answers with an error status. */
function failOnApiErrors(page: Page) {
  const failures: string[] = [];
  page.on('response', response => {
    if (response.url().startsWith(API_URL) && response.status() >= 400) {
      failures.push(`${response.request().method()} ${response.url()} -> ${response.status()}`);
    }
  });
  return () => expect(failures, 'backend calls that failed').toEqual([]);
}

test('the API refuses calls without a token', async ({request}) => {
  expect((await request.get(`${API_URL}/orders`)).status()).toBe(401);
});

test('rejects a wrong password', async ({page}) => {
  await page.goto('/sign-in');
  await page.getByRole('radio', {name: 'Laundry'}).click();
  await page.getByLabel('Email address').fill(ADMIN.email);
  await page.getByLabel('Password', {exact: true}).fill('wrong-password');
  await page.getByRole('button', {name: 'Sign In'}).click();

  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('every main screen loads its data from the backend', async ({page}) => {
  const expectNoApiErrors = failOnApiErrors(page);
  await signIn(page, ADMIN);

  for (const path of ['/orders', '/operations/reception', '/operations/laundry', '/operations/deliveries',
    '/tracking', '/tracking/notifications', '/billing/plans', '/billing/payments',
    '/management/services', '/management/drivers', '/iam/users']) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('alert')).toHaveCount(0);
    });
  }
  expectNoApiErrors();
});

// Twice: the second order checks that each order keeps its own tracking.
for (const run of [1, 2]) test(`order ${run} goes from registration to home delivery`, async ({page}) => {
  test.skip(!!process.env['E2E_BASE_URL'], 'creates real orders: run it only against the local servers');
  const expectNoApiErrors = failOnApiErrors(page);
  const garment = `E2E shirt ${Date.now()}`;
  await signIn(page, OPERATOR);

  let orderNumber = '';
  let orderRow = page.locator('.orders-table tbody tr').filter({hasText: garment});

  await test.step('register the order', async () => {
    await page.goto('/orders/new');
    await page.getByLabel('Customer').fill(String(CLIENT_ID));
    await page.getByLabel('Garment type').fill(garment);
    await page.getByLabel('Color').fill('Blue');
    await page.getByLabel('Quantity').fill('2');
    await page.getByLabel(/Unit price/).fill('10');
    await page.getByRole('button', {name: 'Register order'}).click();

    await expect(page).toHaveURL(/\/orders$/);
    await expect(orderRow).toContainText('Pending');
    orderNumber = (await orderRow.locator('.order-number').innerText()).trim();
    expect(orderNumber).not.toBe('');
  });

  await test.step('confirm the order', async () => {
    await orderRow.getByRole('button', {name: 'View details'}).click();
    await page.getByRole('dialog').getByRole('button', {name: 'Confirm order'}).click();
    await expect(page.getByRole('dialog').getByRole('button', {name: 'Confirm order'})).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(orderRow).toContainText('Confirmed');
  });

  await test.step('receive it in the laundry', async () => {
    await page.goto('/operations/reception');
    const receptionRow = page.getByRole('row').filter({hasText: orderNumber});
    // The app starts the tracking after the reception; leaving the page earlier would cancel it.
    const trackingStarted = page.waitForResponse(response =>
      response.url().endsWith('/orderTrackings') && response.request().method() === 'POST');
    await receptionRow.getByRole('button', {name: 'Receive'}).click();
    await expect(receptionRow).toHaveCount(0);
    expect((await trackingStarted).ok()).toBe(true);
  });

  orderRow = page.getByRole('row').filter({hasText: orderNumber});

  await test.step('process the garments until they are ready', async () => {
    await page.goto('/operations/laundry');
    await expect(orderRow).toContainText('Received');
    for (const next of ['Classified', 'Washing', 'Drying', 'Ironing', 'Ready for delivery']) {
      await orderRow.getByRole('button', {name: /Move to:/}).click();
      await expect(orderRow.locator('.badge')).toHaveText(next);
    }
  });

  let orderId = '';

  await test.step('schedule the home delivery', async () => {
    await orderRow.getByRole('link', {name: 'Schedule delivery'}).click();
    await expect(page).toHaveURL(/\/operations\/deliveries\/new\?orderId=\d+/);
    orderId = new URL(page.url()).searchParams.get('orderId')!;
    await page.getByLabel('Customer').fill('Ana Martínez');
    await page.getByLabel('Type').selectOption({label: 'Delivery'});
    await page.getByLabel('Address').fill('Av. Primavera 123, Surco');
    const driver = page.getByLabel('Driver');
    await expect(driver.locator('option:not([disabled])').first()).toBeAttached();
    await driver.selectOption({index: 1});
    // A driver takes one delivery per hour, so each order gets its own day to avoid a 409.
    const day = new Date(Date.now() + Number(orderId) * 24 * 60 * 60 * 1000);
    await page.getByLabel('Scheduled for').fill(day.toISOString().slice(0, 16));
    await page.getByRole('button', {name: 'Schedule'}).click();
    await expect(page).toHaveURL(/\/operations\/deliveries$/);
  });

  await test.step('drive the delivery to the customer', async () => {
    const deliveryRow = page.getByRole('row')
      .filter({has: page.getByRole('cell', {name: `#${orderId}`, exact: true})});
    await expect(deliveryRow).toContainText('Scheduled');
    await deliveryRow.getByRole('button', {name: 'Advance to next step'}).click();
    await expect(deliveryRow).toContainText('On the way');
    await deliveryRow.getByRole('button', {name: 'Advance to next step'}).click();
    await expect(deliveryRow).toContainText('Completed');
  });

  await test.step('the tracking shows the order as delivered', async () => {
    await page.goto('/tracking');
    await expect(page.getByRole('row').filter({hasText: orderNumber})).toContainText('Delivered');
  });

  expectNoApiErrors();
});
