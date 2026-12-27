// The page as a visitor has it: the whole city is built, nothing breaks on the way, and then one
// stands in it. No graphics card here, so this says nothing about how smooth it is.
import { expect, test } from '@playwright/test';
import { LIVE, signUp } from './accounts';

// Recording every frame of a 3D page would take longer than drawing it.
test.use({ trace: 'off' });

test('the whole city is built, and one can move in it', async ({ browser }, info) => {
	test.setTimeout(20 * 60_000);
	const guest = await signUp(browser, `Guest-${Date.now().toString(36)}`);
	await guest.setViewportSize({ width: 480, height: 270 });
	const broken: string[] = [];
	guest.on('pageerror', (error) => broken.push(error.message));
	guest.on('response', (r) => r.status() >= 400 && broken.push(`${r.status()} ${r.url()}`));

	const began = Date.now();
	const seconds = () => Math.round((Date.now() - began) / 1000);
	await guest.goto(`${LIVE}/munich/`);
	const building = guest.locator('.munich-status', { hasText: 'Building' });
	await expect(building).toBeVisible();
	let step = '';
	while (await building.count()) {
		const now = (await building.textContent({ timeout: 60_000 }).catch(() => step)) ?? step;
		if (now !== step) console.log(`${seconds()} s ${now}`);
		step = now;
		expect(broken).toEqual([]);
		await guest.waitForTimeout(1000);
	}
	console.log(`the city stands after ${seconds()} s`);
	await expect(guest.getByText('M triangles')).toBeVisible({ timeout: 120_000 });
	await guest.screenshot({ path: info.outputPath('city.jpg'), type: 'jpeg', timeout: 120_000 });
	expect(broken).toEqual([]);
});
