// the built web version, as join.texpile.com serves it: src/web starts it
import { expect, test } from '@playwright/test';

for (const [path, opened] of [
	['/', 'Join a Shared Session'],
	['/demo', 'Try the Demo']
])
	test(`${path} opens`, async ({ page }) => {
		await page.goto(path);
		await expect(page.getByText(opened).first()).toBeVisible({ timeout: 60_000 });
		await expect(page.locator('#loading')).toHaveCount(0);
	});

test('a file that does not arrive leaves a way to reload', async ({ page }) => {
	const appFiles = '**/assets/main-*.js';
	await page.route(appFiles, (route) => route.abort());
	await page.goto('/');
	const reload = page.getByRole('button', { name: 'Reload' });
	await expect(reload).toBeVisible();
	await page.unroute(appFiles);
	await reload.click();
	await expect(page.getByText('Join a Shared Session').first()).toBeVisible({ timeout: 60_000 });
});
