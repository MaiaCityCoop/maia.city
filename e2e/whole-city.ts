// The page as a visitor has it: the whole city is built, nothing breaks on the way, and then one
// stands in it. No graphics card here, so this says nothing about how smooth it is, and a picture
// takes minutes: each place has a file and in CI a machine of its own (munich-*.spec.ts).
import { type Browser, expect, type Page, type TestInfo } from '@playwright/test';
import { LIVE, signUp } from './accounts';

/** Down to the street, at one of the places that the panel offers. */
async function goTo(guest: Page, place: string): Promise<void> {
	const button = guest.getByRole('button', { name: place, exact: true });
	if (!(await button.isVisible())) await guest.getByText('Season, weather and places').click();
	await button.click();
	await guest.getByRole('slider', { name: 'Zoom' }).fill('0');
}

/** Whatever breaks from now on: errors of the page, files that do not come, shaders that fail. */
export function listens(guest: Page): string[] {
	const broken: string[] = [];
	guest.on('pageerror', (error) => broken.push(error.message));
	guest.on('response', (r) => r.status() >= 400 && broken.push(`${r.status()} ${r.url()}`));
	// Whatever has a shader that does not compile is missing in the picture, and nothing else says so.
	guest.on('console', (said) => {
		if (/Shader Error|not compiled/.test(said.text())) broken.push(said.text().slice(0, 2000));
	});
	// Whoever walks already goes on without the part that broke, and the page only says so here.
	const says = /^(the city is not whole|a frame failed)/;
	guest.on('console', (it) => says.test(it.text()) && broken.push(it.text()));
	return broken;
}

/** Opens the city and waits until it stands. Returns a clock that began with it. */
export async function stands(guest: Page, address: string, broken: string[]) {
	const began = Date.now();
	const seconds = () => Math.round((Date.now() - began) / 1000);
	await guest.goto(address);
	// One can move long before that; a line at the edge says what is still coming (ui/coming.ts).
	const coming = guest.locator('.munich-coming');
	await expect(coming).toBeVisible({ timeout: 60_000 });
	console.log(`the first picture after ${seconds()} s`);
	let step = '';
	while (!(await guest.locator('[data-whole]').count())) {
		const now = (await coming.textContent({ timeout: 5000 }).catch(() => step)) ?? step;
		if (now !== step) console.log(`${seconds()} s ${now}`);
		step = now;
		expect(broken).toEqual([]);
		await guest.waitForTimeout(1000);
	}
	console.log(`the city stands after ${seconds()} s`);
	return seconds;
}

/** Signs up, waits until the whole city stands, looks at it from above and goes to one place. */
export async function visit(browser: Browser, info: TestInfo, place: string): Promise<void> {
	info.setTimeout(20 * 60_000);
	const guest = await signUp(browser, `Guest-${Date.now().toString(36)}`);
	await guest.setViewportSize({ width: 480, height: 270 });
	const broken = listens(guest);
	const seconds = await stands(guest, `${LIVE}/munich/`, broken);
	await expect(guest.getByText('M triangles')).toBeVisible({ timeout: 120_000 });
	await guest.setViewportSize({ width: 960, height: 540 });
	for (const at of ['', place]) {
		if (at) await goTo(guest, at);
		// The way there, and a moment for what is only built once it is near.
		await guest.waitForTimeout(at ? 25_000 : 5000);
		const path = info.outputPath(`${at || 'city'}.jpg`);
		const seen = await guest.screenshot({ path, type: 'jpeg', quality: 80, timeout: 180_000 });
		// In the log as well, for whoever reads the run without a way to its files.
		console.log(`${seconds()} s ${path.split('/').at(-1)} ${seen.toString('base64')}`);
		expect(broken).toEqual([]);
	}
}
