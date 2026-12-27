// The page as a visitor has it: the whole city is built, nothing breaks on the way, and then one
// stands in it. No graphics card here, so this says nothing about how smooth it is.
import { expect, type Page, test } from '@playwright/test';
import { LIVE, signUp } from './accounts';

/** Where the visitor goes once the city stands. */
const PLACES = ['Karlsplatz', 'Sendlinger Tor', 'Marienplatz'];

/** Down to the street, at one of the places that the panel offers. */
async function goTo(guest: Page, place: string): Promise<void> {
	const button = guest.getByRole('button', { name: place, exact: true });
	if (!(await button.isVisible())) await guest.getByText('Season, weather and places').click();
	await button.click();
	await guest.getByRole('slider', { name: 'Zoom' }).fill('0');
}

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
	await guest.setViewportSize({ width: 960, height: 540 });
	for (const place of ['', ...PLACES]) {
		if (place) await goTo(guest, place);
		// The way there, and a moment for what is only built once it is near.
		await guest.waitForTimeout(place ? 25_000 : 5000);
		const path = info.outputPath(`${place || 'city'}.jpg`);
		const seen = await guest.screenshot({ path, type: 'jpeg', quality: 80, timeout: 180_000 });
		// In the log as well, for whoever reads the run without a way to its files.
		console.log(`${seconds()} s ${path.split('/').at(-1)} ${seen.toString('base64')}`);
		expect(broken).toEqual([]);
	}
});
