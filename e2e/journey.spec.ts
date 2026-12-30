// The way in: a visitor sees the league, signs up with a name and an email, and only then is asked
// about the startup, one question at a time. The way to citizenship is parked: no address leads a
// fresh traveler to it, nor to a checkout.
import { test, expect } from '@playwright/test';
import { LIVE, liveOp, signUp } from './accounts';

const run = Date.now().toString(36);

test('no address leads a fresh traveler to a checkout', async ({ browser }) => {
	// The first account on a fresh live is an admin; make sure ours is a traveler.
	await signUp(browser, `First-${run}`);
	const page = await signUp(browser, `Fresh-${run}`);
	await expect(page.getByRole('navigation', { name: 'Quick' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'avenMAIA (admins only)' })).toBeDisabled();
	await page.getByRole('button', { name: /^Account: / }).click();
	await expect(
		page.getByRole('menu', { name: 'Account' }).locator('strong.traveler')
	).toBeVisible();
	await page.keyboard.press('Escape');

	for (const view of ['journey', 'membership', 'game']) {
		await page.goto(`${LIVE}/?v=${view}`);
		await expect(page.getByRole('heading', { name: 'Solarpunk League' })).toBeVisible();
		await expect(page.getByRole('button', { name: /^Become a citizen/ })).toHaveCount(0);
	}

	// Without a verified email nobody comes to the questions, nor past the server.
	await page.goto(`${LIVE}/?v=nominate`);
	await expect(page.getByLabel(/^Where can we write to you/)).toBeVisible();
	const { status, body } = await liveOp(page, 'league.nominate', {
		...{ startup: 'Sun', country: 'Kenya', line: 'Light.', categories: ['energy'] }
	});
	expect([status, body.error]).toEqual([400, 'email_required']);
});

test('a visitor sees the board and the legal pages without an account', async ({ page }) => {
	await page.goto(LIVE);
	// This is a build for live: it names the first nominees, and shows no sample places or likes.
	await expect(page.getByRole('heading', { name: 'First nominees' })).toBeVisible();
	await expect(page.getByText('Sample numbers')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
	const legal = page.getByRole('navigation', { name: 'Legal' });
	await expect(legal.getByRole('link', { name: 'Site notice' })).toBeVisible();
	await expect(legal.getByRole('link', { name: 'Privacy' })).toBeVisible();
	await page.goto(`${LIVE}/?v=signin`);
	await expect(page.getByRole('button', { name: 'Sign in with this device' })).toBeVisible();
});
