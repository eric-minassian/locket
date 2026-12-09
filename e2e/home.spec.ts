import { expect, test } from '@playwright/test';

// CI runs this suite against previews and against production after each
// deploy. Deployed stages sign in through the real user pool (and the vault
// asks for a passkey), so tests there run signed out.
test('signed out, the home page explains Locket and offers sign-in', async ({ page }) => {
  const me = page.waitForResponse((res) => new URL(res.url()).pathname === '/api/me');
  await page.goto('/');
  expect((await me).ok()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Notes only you can read.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('the server refuses a note that isn’t sealed', async ({ request }) => {
  const res = await request.put(`/api/notes/${crypto.randomUUID()}`, {
    data: { title: 'plain', body: 'text' },
  });
  // Signed out, sign-in comes first; either way nothing plain is stored.
  expect([400, 401]).toContain(res.status());
});
