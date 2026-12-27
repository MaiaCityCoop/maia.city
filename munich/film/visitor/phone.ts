// A visitor with a phone: two thumbs, a small screen and little memory.
import type { Page } from 'playwright';
import { KEPT } from '../../engine/render/attic';
import type { Weight } from '../weight/inside';
import { draws, meter, slide, told, type Tour, until, type Visit } from './hands';

/** Bytes a phone's page may keep on the graphics card: browsers close a tab that asks for more. */
const CARRIES = 350e6;

/** Milliseconds in one place: longer than the card keeps what is out of sight. */
const LINGERS = 1000 * (KEPT + 8);

/** Puts scales into the page before its own script runs (weight/card.ts). */
async function scales(tab: Page): Promise<void> {
	const inside = await Bun.build({
		entrypoints: [new URL('../weight/inside.ts', import.meta.url).pathname],
		...{ target: 'browser' as const, format: 'iife' as const }
	});
	await tab.addInitScript(await inside.outputs[0]!.text());
}

async function weighs(tab: Page, where: string, check: Visit['check']): Promise<void> {
	const { held, all, most, parts } = await tab.evaluate(() =>
		(globalThis as unknown as { weigh: () => Weight }).weigh()
	);
	const hand = await tab.context().newCDPSession(tab);
	await hand.send('HeapProfiler.collectGarbage');
	const heap = (await hand.send('Runtime.getHeapUsage')) as unknown as Record<string, number>;
	const MB = (bytes = 0) => `${(bytes / 1e6).toFixed(0)} MB`;
	check(
		`a phone can carry it ${where}`,
		most <= CARRIES,
		`${MB(all)} on the card (${MB(held.textures)} pictures, ${MB(held.surfaces)} surfaces, ` +
			`${MB(held.buffers)} corners), at most ${MB(most)}; in the page ${MB(heap.usedSize)} of ` +
			`objects and ${MB(heap.backingStorageSize)} of arrays`
	);
	if (most <= CARRIES) return;
	// Whoever has to make it lighter wants to know where to begin.
	const heavy = parts.sort((a, b) => b.textures + b.buffers - a.textures - a.buffers).slice(0, 12);
	for (const { name, textures, buffers } of heavy)
		console.log(`       ${name || '-'}: ${MB(textures)} pictures, ${MB(buffers)} corners`);
}

const cardOf = (tab: Page) =>
	tab.evaluate(() => (globalThis as unknown as { weigh: () => Weight }).weigh().all);

/** What may be left on the card of places one has seen and left again. */
const LEFT = 60e6;
/** Far from each other, so that each has to go while one is at the next. */
const TRIPS = ['the football ground', 'an Oktoberfest tent', 'a back yard', 'a tram'];

/** Whether the page was opened anew since it was marked, as a small city is for a far place. */
async function anew(tab: Page): Promise<boolean> {
	const gone = () => !(globalThis as { stayed?: boolean }).stayed;
	const left = await tab.waitForFunction(gone, null, { timeout: 8000 }).catch(() => null);
	if (left) await tab.waitForSelector('.munich-panel');
	return !!left;
}

/** Goes where the menu leads and comes back: nothing of it may be carried along for ever. */
async function trips(tab: Page, check: Visit['check'], picture: Visit['picture']): Promise<void> {
	const before = await cardOf(tab);
	let opened = 0;
	for (const place of TRIPS) {
		const button = tab.getByRole('button', { name: place, exact: true });
		if (!(await button.isVisible())) await tab.click('.munich-menu');
		// A small city offers only what it can keep.
		if (!(await button.isVisible())) continue;
		await tab.evaluate(() => Object.assign(globalThis, { stayed: true }));
		await button.click();
		if (await anew(tab)) opened++;
		await draws(tab);
		await Bun.sleep(LINGERS);
		await picture(place.replaceAll(' ', '-'));
		await weighs(tab, `after ${place}`, check);
	}
	// A page opened anew carries nothing along.
	if (opened) return check('opens anew for a far place', true, `${opened} times`);
	await Bun.sleep(LINGERS);
	const left = (await cardOf(tab)) - before;
	check('gives back what it left behind', left < LEFT, `${(left / 1e6).toFixed(0)} MB more`);
}

type Finger = { x: number; y: number; id: number };
/** Puts fingers down, moves them from one place to the next, and lifts them. */
async function touch(tab: Page, from: Finger[], to: Finger[], rest = 0): Promise<void> {
	const hand = await tab.context().newCDPSession(tab);
	const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) =>
		hand.send('Input.dispatchTouchEvent', { type, touchPoints });
	await send('touchStart', from);
	for (let i = 1; i <= 8; i++) {
		const share = i / 8;
		const on = (a: number, b: number) => a + (b - a) * share;
		await send(
			'touchMove',
			from.map((f, k) => ({ ...f, x: on(f.x, to[k]!.x), y: on(f.y, to[k]!.y) }))
		);
	}
	await Bun.sleep(rest);
	await send('touchEnd', []);
	await hand.detach();
}

export const phone: Tour = async ({ tab, open, check, picture }) => {
	await scales(tab);
	const opened = open();
	// More than one line may stand there: that one can move soon, and what a phone gets.
	await tab.waitForSelector('.munich-status small');
	const lines = await tab.locator('.munich-status small').allTextContents();
	const said = lines.join(' ');
	check('says that a computer shows more', said.includes('computer'), said);
	await picture('loading');
	check('opens', true, `${await opened} ms`);
	await draws(tab);
	const wide = await tab.evaluate(() => document.documentElement.scrollWidth);
	check('is no wider than the screen', wide <= 390, wide);
	await weighs(tab, 'over the city', check);
	await slide(tab, 'zoom', 0);
	await until(tab, 'zoom=0&');
	await draws(tab);
	await picture('street');
	await weighs(tab, 'in the street', check);
	await thumbs(tab, check);
	await picture('above');
	await weighs(tab, 'after a walk', check);
	await tab.setViewportSize({ width: 844, height: 390 });
	await tab.waitForFunction(() => {
		const { width, height } = document.querySelector('canvas')!;
		return width > height && Math.abs(width / height - innerWidth / innerHeight) < 0.05;
	});
	check('lies on its side', await draws(tab));
	await picture('lying');
	await tab.setViewportSize({ width: 390, height: 844 });
	await trips(tab, check, picture);
};

/** Walks with the stick, and pinches from the street up over the roofs. */
async function thumbs(tab: Page, check: Visit['check']): Promise<void> {
	// High over the city there is nothing to walk on, so it is not looked for there.
	check('shows a stick for the thumb', await tab.isVisible('.munich-stick'), await meter(tab));
	const from = await told(tab, 'at');
	const stick = (await (await tab.$('.munich-stick'))!.boundingBox())!;
	const thumb = { x: stick.x + stick.width / 2, y: stick.y + stick.height / 2, id: 1 };
	const walked = touch(tab, [thumb], [{ ...thumb, y: thumb.y - 60 }], 15_000);
	await tab.waitForFunction((was) => !location.hash.includes(was!), from, { timeout: 90_000 });
	await walked;
	check('walks under the thumb', true, `${from} to ${await told(tab, 'at')}`);
	for (let i = 0; i < 6 && Number(await told(tab, 'zoom')) < 0.4; i++) {
		const apart = [
			{ x: 110, y: 160, id: 1 },
			{ x: 280, y: 480, id: 2 }
		];
		const near = [
			{ x: 185, y: 300, id: 1 },
			{ x: 205, y: 340, id: 2 }
		];
		await touch(tab, apart, near);
		await draws(tab);
	}
	const zoom = Number(await told(tab, 'zoom'));
	check('two fingers lift one over the roofs', zoom >= 0.4, zoom);
}
