import { expect, test } from '@playwright/test';
import { LIVE, signUp } from './accounts';

test('the 3D city opens for everyone with an account, and for nobody else', async ({ browser }) => {
	const stranger = await (await browser.newContext()).newPage();
	const asked: string[] = [];
	stranger.on('request', (r) => asked.push(new URL(r.url()).pathname));
	await stranger.goto(`${LIVE}/munich/`);
	await expect(stranger.getByRole('button', { name: 'Sign in with this device' })).toBeVisible();
	await expect(stranger.locator('canvas')).toHaveCount(0);
	// Nothing of the city is loaded before that.
	expect(asked.filter((path) => path.endsWith('.bin'))).toEqual([]);

	const guest = await signUp(browser, `Guest-${Date.now().toString(36)}`);
	await guest.goto(`${LIVE}/munich/`);
	// The canvas comes with the script of the city, and right after it a machine without a card is busy
	// with the first sky for longer than five seconds; whoever asks then gets no answer.
	await expect(guest.locator('canvas')).toHaveCount(1, { timeout: 60_000 });
	await expect(guest.getByRole('button', { name: 'Sign in with this device' })).toHaveCount(0);
});
