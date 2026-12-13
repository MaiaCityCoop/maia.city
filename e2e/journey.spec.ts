// I-159: a fresh traveler lands on the journey at level 1 and never sees a checkout before level
// 3: not on the journey, not on the membership (which names the next step instead), not on the
// game screen, whose "Become a citizen" leads back to the journey.
import { test, expect } from '@playwright/test';
import { LIVE, signUp } from './accounts';

const run = Date.now().toString(36);

test('fresh traveler never sees a checkout before level 3', async ({ browser }) => {
	// The first account on a fresh live is an admin; make sure ours is a traveler.
	await signUp(browser, `First-${run}`);
	const page = await signUp(browser, `Fresh-${run}`);
	// I-195: the traveler has the pill too: home, and the account with their role.
	await expect(page.getByRole('navigation', { name: 'Quick' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Talk to avenMAIA' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'avenMAIA (admins only)' })).toBeDisabled();
	await page.getByRole('button', { name: /^Account: / }).click();
	await expect(
		page.getByRole('menu', { name: 'Account' }).locator('strong.traveler')
	).toBeVisible();
	await page.keyboard.press('Escape');

	const level1 = page.getByRole('heading', { name: 'Level 1 · Traveler' });
	const checkout = page.getByRole('button', { name: /^Become a citizen(:|$)/ });
	await expect(level1).toBeVisible();
	await expect(checkout).toHaveCount(0);

	await page.goto(`${LIVE}/?v=membership`);
	await expect(page.getByText('Level 1. Add your email to reach level 2.')).toBeVisible();
	await expect(page.getByRole('button', { name: /^Become a citizen:/ })).toHaveCount(0);
	await page.getByRole('button', { name: 'Your journey' }).click();
	await expect(level1).toBeVisible();

	await page.goto(`${LIVE}/?v=game`);
	await expect(page.getByRole('heading', { name: 'For citizens' })).toBeVisible();
	await page.getByRole('button', { name: 'Become a citizen' }).click();
	await expect(level1).toBeVisible();
	await expect(checkout).toHaveCount(0);
});
