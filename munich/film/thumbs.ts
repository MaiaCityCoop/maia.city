// The controls of a phone, tried with real touches in a real browser over a stand-in for the city:
// both thumbs, a pinch from the eyes to the skyline, the buttons, the menu, and a page that stays
// still. It says what does not hold and takes pictures of every state of the screen.
//
//   bun munich/film/thumbs.ts <outDir> [iphone|small]
import { mkdirSync, readFileSync } from 'node:fs';
import { type Browser, chromium, type Page } from 'playwright';
import { boxes, eye, Hand, seenAt } from './thumbs/hand';

const ROOT = new URL('../', import.meta.url).pathname;
const [out, only] = process.argv.slice(2);
if (!out) throw new Error('say where: bun munich/film/thumbs.ts <outDir>');
mkdirSync(out, { recursive: true });

/** With what a notch, round corners and the bar at the lower edge take, upright and lying. */
const PHONES = {
	iphone: { width: 390, height: 844, upright: [47, 0, 34, 0], lying: [0, 47, 21, 47] },
	small: { width: 360, height: 740, upright: [24, 0, 0, 0], lying: [0, 24, 0, 0] }
} as const;

const wrong: string[] = [];
const check = (what: string, fine: boolean, more: unknown = '') => {
	console.log(`${fine ? 'ok  ' : 'FAIL'} ${what}`, more);
	if (!fine) wrong.push(what);
};

async function serve() {
	const built = await Bun.build({ entrypoints: [`${ROOT}film/thumbs/page.ts`], target: 'browser' });
	if (!built.success) throw new AggregateError(built.logs, 'the page did not build');
	const js = await built.outputs[0]!.text();
	const css = ['munich.css', 'thumbs.css'].map((f) => readFileSync(`${ROOT}ui/${f}`, 'utf8'));
	const files: Record<string, [string, string]> = {
		'/': [readFileSync(`${ROOT}page/index.html`, 'utf8'), 'text/html'],
		'/munich.js': [js, 'text/javascript'],
		'/munich.css': [css.join('\n'), 'text/css']
	};
	return Bun.serve({
		port: 0,
		fetch(req) {
			const [body, type] = files[new URL(req.url).pathname] ?? ['', 'text/plain'];
			return new Response(body, {
				status: type === 'text/plain' ? 204 : 200,
				headers: { 'content-type': type }
			});
		}
	});
}

type Try = { name: string; tab: Page; hand: Hand; wide: number; high: number };

/** Nothing covers anything else or the middle, nothing leaves the screen, all is big enough. */
async function lies({ name, tab, wide, high }: Try, state: string, expected: string[]) {
	const all = await boxes(tab);
	const there = all.map((b) => b.name);
	const faults = expected.filter((n) => !there.includes(n)).map((n) => `no ${n}`);
	for (const [i, a] of all.entries()) {
		if (a.x < 0 || a.y < 0 || a.x + a.w > wide + 0.5 || a.y + a.h > high + 0.5)
			faults.push(`${a.name} leaves the screen`);
		if (a.x < wide / 2 && a.x + a.w > wide / 2 && a.y < high / 2 && a.y + a.h > high / 2)
			faults.push(`${a.name} covers the middle`);
		if (!['tip', 'panel', 'tabs'].includes(a.name) && Math.min(a.w, a.h) < 48)
			faults.push(`${a.name} is only ${a.w.toFixed(0)} x ${a.h.toFixed(0)}`);
		if (a.text < 13) faults.push(`${a.name} is written in ${a.text}px`);
		for (const b of all.slice(i + 1))
			if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
				faults.push(`${a.name} and ${b.name} overlap`);
	}
	check(`${name}: ${state} lies well`, !faults.length, faults.length ? faults : there.join(' '));
	await tab.screenshot({ path: `${out}/${name}-${state}.jpg`, type: 'jpeg', quality: 86 });
}

/** Waits until something has come up and is no longer fading in. */
const shown = (tab: Page, query: string) =>
	tab.waitForFunction((q) => {
		const node = document.querySelector(q);
		return node && getComputedStyle(node).opacity === '1';
	}, query);

const middle = async (tab: Page, query: string) => {
	const box = (await tab.locator(query).boundingBox())!;
	return [box.x + box.width / 2, box.y + box.height / 2] as const;
};

/** The left thumb walks while the right one looks around and takes hold of the car. */
async function street({ name, tab, hand, wide, high }: Try) {
	const [sx, sy] = await middle(tab, '.munich-stick');
	const a = await eye(tab);
	await hand.down(1, sx, sy);
	await hand.to([1, sx, sy - 48]);
	await hand.frames(20);
	const slow = await eye(tab);
	await hand.down(2, wide * 0.6, high * 0.42);
	await hand.glide(10, [2, wide * 0.6 - 60, high * 0.42]);
	const b = await eye(tab);
	check(`${name}: walks and looks at once`, a.z - b.z > 0.5 && b.yaw - a.yaw > 0.2, {
		...{ walked: (a.z - b.z).toFixed(2), turned: (b.yaw - a.yaw).toFixed(2) }
	});
	await hand.glide(10, [2, wide * 0.6, high * 0.42]);
	await hand.up(2);
	await hand.to([1, sx, sy - 96]);
	await hand.frames(20);
	const [c, fast] = [await eye(tab), await tab.locator('.munich-stick.fast').count()];
	await hand.frames(20);
	const d = await eye(tab);
	check(`${name}: hurries farther out`, fast === 1 && c.z - d.z > (a.z - slow.z) * 1.5, {
		...{ slow: (a.z - slow.z).toFixed(2), fast: (c.z - d.z).toFixed(2) }
	});
	await hand.up(1);
	await hand.frames(30);
	const rest = await eye(tab);
	await hand.frames(10);
	check(`${name}: stands when the thumb is gone`, Math.abs(rest.z - (await eye(tab)).z) < 0.02);
}

async function car(t: Try) {
	const { name, tab, hand, wide, high } = t;
	await shown(tab, '.munich-hint.there');
	await lies(t, 'beside-a-car', ['hint', 'stick', 'menu', 'up']);
	const [sx, sy] = await middle(tab, '.munich-stick');
	const [hx, hy] = await middle(tab, '.munich-hint');
	await hand.down(1, sx, sy);
	await hand.tap(hx, hy, 2);
	await hand.up(1);
	await hand.frames(80);
	const says = await tab.textContent('.munich-hint');
	const { way } = await eye(tab);
	check(`${name}: gets in with the button while the other thumb rests`, way === 'wheel', says);
	await tab.screenshot({ path: `${out}/${name}-at-the-wheel.jpg`, type: 'jpeg', quality: 86 });
	await hand.tap(wide / 2, high / 2);
	await hand.frames(10);
	check(`${name}: a tap on the picture throws nobody out`, (await eye(tab)).way === 'wheel');
	await hand.tap(...(await middle(tab, '.munich-hint')));
	await hand.frames(80);
	check(`${name}: gets out as easily`, (await eye(tab)).way === 'foot');
	await hand.tap(wide / 2, high * 0.4);
	await hand.frames(70);
	const again = (await eye(tab)).way;
	check(`${name}: gets in with a tap on the picture`, again === 'wheel', again);
	await hand.tap(...(await middle(tab, '.munich-hint')));
	await hand.frames(80);
}

/** Out to the skyline and back with two fingers, watched frame by frame. */
async function pinch({ name, tab, hand, wide, high }: Try) {
	const from = await tab.evaluate(() => (globalThis as any).track.length as number);
	const [mx, my] = [wide / 2, high * 0.45];
	const [r, up] = [wide * 0.36, high * 0.12];
	await hand.down(1, mx - r, my + up);
	await hand.down(2, mx + r, my - up);
	await hand.glide(24, [1, mx - 28, my + 10], [2, mx + 28, my - 10]);
	await hand.up(1);
	await hand.up(2);
	await hand.frames(70);
	const high1 = await eye(tab);
	check(`${name}: one pinch leads from the eyes to the skyline`, high1.y > 90, high1.y.toFixed(0));
	const leap = await tab.evaluate((begin) => {
		const track = (globalThis as any).track.slice(begin) as number[][];
		let most = 0;
		for (let i = 1; i < track.length; i++) {
			const [a, b] = [track[i - 1]!, track[i]!];
			const far = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!);
			most = Math.max(most, far / Math.max(b[1]!, 2) / Math.max(b[3]! * 60, 1));
		}
		return most;
	}, from);
	// Frames are uneven here; how soft it is to a hair is what gates/thumbs.test.ts measures.
	check(`${name}: without a jump`, leap < 0.4, leap.toFixed(3));
}

async function above(t: Try) {
	const { name, tab, hand, wide, high } = t;
	await lies(t, 'above', ['menu', 'down']);
	const [x, y] = [wide * 0.4, high * 0.62];
	await hand.down(1, x, y);
	await hand.glide(4, [1, x + 12, y]);
	const { at } = await eye(tab);
	await hand.glide(12, [1, x + 110, y - 90]);
	await hand.frames(2);
	const now = await seenAt(tab, at!);
	const off = Math.hypot(now.x - x - 110, now.y - y + 90);
	check(
		`${name}: the point one touched stays under the finger`,
		off < 3,
		`${off.toFixed(1)} px off`
	);
	// Rested first, it lies still; let go while it moves, it slides on.
	await Bun.sleep(100);
	await hand.up(1);
	const laid = await eye(tab);
	await hand.frames(20);
	const lain = await eye(tab);
	await hand.down(1, x, y);
	await hand.flick(1, 108, -72);
	await hand.frames(1);
	const held = await eye(tab);
	await hand.frames(30);
	const slid = await eye(tab);
	const [rest, on] = [
		Math.hypot(lain.x - laid.x, lain.z - laid.z),
		Math.hypot(slid.x - held.x, slid.z - held.z)
	];
	check(`${name}: a flick slides on, a rested finger does not`, rest < 1 && on > 5, [rest, on]);
	await turns(t, slid.yaw);
}

/** Two fingers that turn round their middle, and two side by side that go up together. */
async function turns({ name, tab, hand, wide, high }: Try, yaw: number) {
	const [mx, my, r] = [wide / 2, high * 0.55, Math.min(wide, high) * 0.3];
	await hand.down(1, mx - r, my);
	await hand.down(2, mx + r, my);
	for (let a = 0.05; a <= 0.8; a += 0.05) {
		const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
		await hand.to([1, mx - c, my - s], [2, mx + c, my + s]);
		await hand.frames(1);
	}
	const by = Math.abs((await eye(tab)).yaw - yaw);
	await hand.up(1);
	await hand.up(2);
	check(`${name}: a twist turns the city`, by > 0.5, by.toFixed(2));
	await hand.frames(40);
	const was = await eye(tab);
	await hand.down(1, mx - 60, my);
	await hand.down(2, mx + 60, my);
	await hand.glide(12, [1, mx - 60, my - 70], [2, mx + 60, my - 70]);
	const now = await eye(tab);
	await hand.up(1);
	await hand.up(2);
	const tips = now.pitch - was.pitch;
	check(`${name}: two fingers side by side tip the view`, tips > 0.1, tips.toFixed(2));
	await hand.frames(60);
}

async function down(t: Try) {
	const { name, tab, hand, wide, high } = t;
	await hand.tap(wide * 0.6, high * 0.55);
	await Bun.sleep(60);
	await hand.tap(wide * 0.6 + 4, high * 0.55);
	await tab.waitForFunction(() => (globalThis as any).mover.view.zoom === 0, null, {
		timeout: 30_000
	});
	const there = await tab.evaluate(() => {
		const { mover, city } = globalThis as any;
		return !city.walls.blocks(mover.walker.x, mover.walker.z);
	});
	check(`${name}: two taps land in the open`, there);
	await lies(t, 'landed', ['stick', 'menu', 'up']);
	await hand.tap(...(await middle(tab, '.munich-ways .up')));
	await hand.frames(150);
	const { y } = await eye(tab);
	check(`${name}: the button leads up`, y > 120, y.toFixed(0));
	await lies(t, 'skyline', ['menu', 'down']);
	await hand.tap(...(await middle(tab, '.munich-ways .down')));
	await tab.waitForFunction(() => (globalThis as any).mover.view.zoom === 0, null, {
		timeout: 30_000
	});
	check(`${name}: and the other one down again`, true);
}

/** Scrolls, zooms, marks, long presses: whatever a page would do by itself. */
async function still(t: Try) {
	const { name, tab, hand, wide, high } = t;
	await tab.evaluate(() => {
		addEventListener('contextmenu', (e) => {
			(globalThis as any).menu = !e.defaultPrevented;
		});
	});
	await hand.down(1, wide / 2, high * 0.7);
	await Bun.sleep(900);
	await hand.glide(6, [1, wide / 2, high * 0.2]);
	await hand.up(1);
	await hand.tap(...(await middle(tab, '.munich-menu')));
	await shown(tab, '.munich-panel:not([inert])');
	await lies(t, 'menu', ['panel', 'menu']);
	const [px, py] = [wide * 0.75, high * 0.3];
	const last = tab.locator('.munich-panel');
	const roll = () => last.evaluate((p) => [p.scrollTop, p.scrollHeight - p.clientHeight]);
	await tab.locator('.munich-more summary').click();
	const set = () => tab.locator('input').evaluateAll((all) => all.map((i) => (i as any).value));
	const before = await set();
	await hand.down(1, px, py + 60);
	await hand.glide(8, [1, px, py - 60]);
	await hand.up(1);
	const after = await set();
	check(`${name}: scrolling moves no slider`, `${before}` === `${after}`, [before, after]);
	const [rolled, most] = (await roll()) as [number, number];
	check(`${name}: the menu scrolls by itself`, most < 2 || rolled > 5, `${rolled} of ${most}`);
	await tab.screenshot({ path: `${out}/${name}-menu-more.jpg`, type: 'jpeg', quality: 86 });
	const page = await tab.evaluate(() => ({
		...{ x: scrollX, y: scrollY, scale: visualViewport!.scale, menu: !!(globalThis as any).menu },
		marked: String(getSelection()),
		wide: document.documentElement.scrollWidth - innerWidth,
		high: document.documentElement.scrollHeight - innerHeight
	}));
	const calm = !page.x && !page.y && page.scale === 1 && !page.marked && !page.menu;
	check(`${name}: the page stays still`, calm && page.wide <= 0 && page.high <= 0, page);
	const small = await tab.evaluate(() =>
		[...document.querySelectorAll('.munich-panel :is(button, input, a, summary)')]
			.map((it) => [it.textContent || it.id, it.getBoundingClientRect().height] as const)
			.filter(([, h]) => h && h < 47.5)
	);
	check(`${name}: everything in the menu is as high as a thumb is wide`, !small.length, small);
	await tab.locator('.munich-panel button', { hasText: 'Isartor' }).tap();
	const shut = await last.evaluate((p) => (p as HTMLElement).inert);
	check(`${name}: whoever has chosen a place sees it`, shut);
}

async function play(browser: Browser, home: string, kind: keyof typeof PHONES, lying: boolean) {
	const { width, height, ...edges } = PHONES[kind];
	const [wide, high] = lying ? [height, width] : [width, height];
	const name = `${kind}-${lying ? 'lying' : 'upright'}`;
	const context = await browser.newContext({
		...{ viewport: { width: wide, height: high }, deviceScaleFactor: 1 },
		...{ isMobile: true, hasTouch: true }
	});
	const tab = await context.newPage();
	tab.on('pageerror', (e) => check(`${name}: ${e.message}`, false, e.stack));
	const line = await context.newCDPSession(tab);
	const [top, right, bottom, left] = edges[lying ? 'lying' : 'upright'];
	const insets = { top, right, bottom, left };
	await line
		.send('Emulation.setSafeAreaInsetsOverride' as never, { insets } as never)
		.catch((e: Error) => console.log('no safe areas here:', e.message));
	tab.setDefaultTimeout(90_000);
	const place = '#at=48.1374,11.5755&zoom=0&look=0&time=12:00&season=summer&weather=clear';
	await tab.goto(`${home}${place}`, { waitUntil: 'commit' });
	await tab.waitForFunction(() => (globalThis as any).frames > 5);
	const hand = new Hand(tab, line);
	const t: Try = { name, tab, hand, wide, high };
	await lies(t, 'street', ['stick', 'menu', 'up', 'tip', 'tabs']);
	for (const part of [street, still, pinch, above, down]) await part(t);
	// Beside the car, whatever happened before.
	await tab.evaluate(() => {
		const { mover: m, city } = globalThis as any;
		const car = city.parts[0].street.place(0);
		Object.assign(m.walker, { x: car.x - 1.9, z: car.z, yaw: 0, pitch: 0 });
	});
	await car(t);
	if (!lying) {
		await hand.down(1, wide * 0.6, high * 0.4);
		await tab.setViewportSize({ width: high, height: wide });
		await hand.up(1);
		await hand.frames(10);
		const sheet = await tab.evaluate(() => {
			const { width: w, height: h } = document.querySelector('canvas')!;
			return Math.abs(w / h - innerWidth / innerHeight);
		});
		check(`${name}: goes on when the phone is turned`, sheet < 0.02);
	}
	await context.close();
}

const server = await serve();
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
for (const kind of ['iphone', 'small'] as const)
	for (const lying of [false, true])
		if (!only || only === kind)
			await play(browser, server.url.href, kind, lying).catch((e: Error) =>
				check(`${kind} ${lying ? 'lying' : 'upright'} comes to its end`, false, e.message)
			);
await browser.close();
server.stop(true);
console.log(wrong.length ? `${wrong.length} faults:\n${wrong.join('\n')}` : 'everything in reach');
process.exit(wrong.length ? 1 : 0);
