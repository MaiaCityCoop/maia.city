// The city on a phone is another one: smaller, built out of tiles, and one walks in it under one's
// own thumb. Whether it opens says little: the walker is only made once it stands.
import { expect, type Page, test } from '@playwright/test';
import { LIVE, signUp } from './accounts';
import { listens, stands } from './whole-city';

// Recording every frame of a 3D page would take longer than drawing it.
test.use({ trace: 'off' });

/** A small phone, for nobody here has a graphics card. */
const PHONE = {
	...{ viewport: { width: 320, height: 568 }, deviceScaleFactor: 1 },
	...{ isMobile: true, hasTouch: true }
};
/** Marienplatz, in the street. */
const THERE = `${LIVE}/munich/#at=48.13718,11.57531&zoom=0&look=20&up=0&time=11:00&season=summer&weather=clear`;

/** Where one stands, in metres north and east of the equator's corner. */
async function at(guest: Page): Promise<[number, number]> {
	const [lat, lon] = await guest.evaluate(() =>
		new URLSearchParams(location.hash.slice(1)).get('at')!.split(',').map(Number)
	);
	return [lat! * 111_200, lon! * 111_320 * Math.cos((lat! * Math.PI) / 180)];
}

test('on a phone the city stands, and one walks in it under the thumb', async ({
	browser
}, info) => {
	info.setTimeout(20 * 60_000);
	const guest = await signUp(browser, `Phone-${Date.now().toString(36)}`, PHONE);
	const broken = listens(guest);
	const seconds = await stands(guest, THERE, broken);
	const base = guest.locator('.munich-stick');
	// Whoever cannot walk gets no stick: then this names what broke.
	const ready = async () => [...broken, await base.isVisible()];
	await expect.poll(ready, { timeout: 120_000, intervals: [1000] }).toEqual([true]);
	// The page writes down where one stands only once it draws.
	await guest.waitForTimeout(10_000);
	expect(broken).toEqual([]);

	const [north, east] = await at(guest);
	const stick = (await base.boundingBox())!;
	const thumb = { x: stick.x + stick.width / 2, y: stick.y + stick.height / 2, id: 1 };
	const hand = await guest.context().newCDPSession(guest);
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: (typeof thumb)[]) =>
		hand.send('Input.dispatchTouchEvent', { type, touchPoints });
	await touch('touchStart', [thumb]);
	await touch('touchMove', [{ ...thumb, y: thumb.y - stick.height / 2 }]);
	const gone = async () => {
		expect(broken).toEqual([]);
		const [n, e] = await at(guest);
		return Math.hypot(n - north, e - east);
	};
	await expect.poll(gone, { timeout: 180_000, intervals: [1000] }).toBeGreaterThan(3);
	await touch('touchEnd', []);
	const path = info.outputPath('phone.jpg');
	const seen = await guest.screenshot({ path, type: 'jpeg', quality: 80, timeout: 180_000 });
	console.log(`${seconds()} s phone.jpg ${seen.toString('base64')}`);
	expect(broken).toEqual([]);
});
