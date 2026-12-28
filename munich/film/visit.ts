// A visitor from the outside: opens the finished page in a real browser and uses it as people do.
// It fails on every error the browser reports and on everything that did not happen.
//
//   bun munich/film/visit.ts [outDir] [day|card|light|phone|broken ...] [page:<folder>]
//
//   day     start, walk, change the hour, resize, sleep and wake, choose another picture
//   card    the graphics card is taken away and given back, then taken away for good
//   light   the smallest version by its link, as the card leaves it
//   phone   a small screen and fingers: walk, pinch up to the skyline, turn the phone; and what
//           all of it weighs on the graphics card
//   broken  no WebGL 2, a file that does not come, a file of yesterday's version
//   page:   a page that is built already; without it, it is built from the tree as it stands
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, type BrowserContextOptions, chromium, type Page } from 'playwright';
import { buildPage } from '../page/build';
import { phone } from './visitor/phone';
import { draws, meter, slide, told, type Tour, until, type Visit } from './visitor/hands';

/** Software drawing on a busy machine takes its time. */
const PATIENCE = 900_000;
const [out = tmpdir(), ...rest] = process.argv.slice(2);
const built = rest.find((word) => word.startsWith('page:'))?.slice(5);
const only = rest.filter((word) => !word.startsWith('page:'));
const [WIDE, HIGH] = [640, 400];
/** A card that lies over the picture and asks for something. */
const CARD = '.munich-notice:not([hidden])';
/** Either there is a city, or a sentence says why not. */
const ENDS = '.munich[data-whole], .munich-notice:not([hidden]), .empty';

function serve(folder: string) {
	return Bun.serve({
		port: 0,
		idleTimeout: 255,
		async fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/favicon.ico') return new Response(null, { status: 204 });
			const file = Bun.file(join(folder, path === '/' ? 'index.html' : path));
			return (await file.exists()) ? new Response(file) : new Response('', { status: 404 });
		}
	});
}

const wrong: string[] = [];

async function visitor(
	{ browser, home }: { browser: Browser; home: string },
	name: string,
	like: BrowserContextOptions = {}
): Promise<Visit> {
	const context = await browser.newContext({ viewport: { width: WIDE, height: HIGH }, ...like });
	const tab = await context.newPage();
	tab.setDefaultTimeout(PATIENCE);
	const errors: string[] = [];
	tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	tab.on('pageerror', (e) => errors.push(`${e.message}\n${e.stack ?? ''}`));
	// Nothing may come from a foreign host.
	tab.on('request', (r) => {
		if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(home))
			errors.push(`asked a foreign host: ${r.url()}`);
	});
	const check: Visit['check'] = (what, fine, more = '') => {
		console.log(`${fine ? 'ok  ' : 'FAIL'} ${name}: ${what} ${more}`);
		if (!fine) wrong.push(`${name}: ${what}`);
	};
	return {
		...{ tab, home, errors, check },
		async open(path = '') {
			const start = performance.now();
			await tab.goto(home + path);
			await tab.waitForSelector(ENDS);
			const said = await tab.$('.munich-notice:not([hidden]), .empty');
			if (said) throw new Error(`it did not open: ${await said.textContent()}`);
			return Math.round(performance.now() - start);
		},
		picture: async (what) => {
			await tab.screenshot({ path: `${out}/${name}-${what}.jpg`, type: 'jpeg', quality: 88 });
		}
	};
}

/** Takes the card away, and gives it back after a while if there is one. */
const loseCard = (tab: Page, back?: number) =>
	tab.evaluate((ms) => {
		const card = document.querySelector('canvas')!.getContext('webgl2')!;
		const hand = card.getExtension('WEBGL_lose_context')!;
		hand.loseContext();
		if (ms !== undefined) setTimeout(() => hand.restoreContext(), ms);
	}, back);

const day: Tour = async ({ tab, open, check, picture }) => {
	check('opens', true, `${await open()} ms`);
	await draws(tab);
	await picture('start');
	await slide(tab, 'zoom', 0);
	await until(tab, 'zoom=0&');
	const from = await told(tab, 'at');
	await tab.focus('canvas');
	await tab.keyboard.down('KeyW');
	await tab.waitForFunction((was) => !location.hash.includes(was!), from, { timeout: 90_000 });
	await tab.keyboard.up('KeyW');
	check('walks', (await told(tab, 'at')) !== from, `${from} to ${await told(tab, 'at')}`);
	await slide(tab, 'time', 21.5);
	await until(tab, 'time=21:30');
	await draws(tab);
	await picture('evening');
	check('changes the hour', (await told(tab, 'time')) === '21:30');
	await tab.setViewportSize({ width: 420, height: 560 });
	await tab.waitForFunction(() => {
		const { width, height } = document.querySelector('canvas')!;
		return Math.abs(width / height - innerWidth / innerHeight) < 0.02;
	});
	check('follows the window', await draws(tab));
	const hand = await tab.context().newCDPSession(tab);
	await hand.send('Page.setWebLifecycleState', { state: 'frozen' });
	await Bun.sleep(8000);
	await hand.send('Page.setWebLifecycleState', { state: 'active' });
	check('wakes after a sleep', await draws(tab));
	// In a window as narrow as a phone the panel is folded behind its button.
	if (await tab.isVisible('.munich-menu')) await tab.click('.munich-menu');
	await tab.click('.munich-more summary');
	await tab.click('text=Balanced');
	const kept = await tab.evaluate(() => localStorage.getItem('munich.picture'));
	check('remembers the picture one chose', kept === 'balanced' && (await draws(tab)), kept);
	await picture('balanced');
};

const card: Tour = async ({ tab, open, check, picture }) => {
	if (!(await tab.$('.munich-panel')))
		await open('#at=48.13880,11.57300&zoom=0&look=40&time=17:00&season=autumn&weather=clear');
	await draws(tab);
	const place = await told(tab, 'at');
	const hour = await told(tab, 'time');
	const was = await meter(tab);
	await picture('before');
	await loseCard(tab, 1500);
	await tab.waitForSelector('.munich-notice:not([hidden])');
	check('says that the card is away', true, await tab.textContent('.munich-notice p'));
	await picture('away');
	check('stops drawing', (await tab.$('.munich-panel')) === null);
	const since = performance.now();
	await tab.waitForSelector('.munich-panel');
	const took = `${Math.round(performance.now() - since)} ms`;
	await draws(tab);
	const [at, time] = [await told(tab, 'at'), await told(tab, 'time')];
	check(
		'goes on at the same place and hour',
		at === place && time === hour,
		`${at} ${time} ${took}`
	);
	console.log(`     before: ${was}\n     after:  ${await meter(tab)}`);
	await picture('back');
	await loseCard(tab);
	await tab.click('text=Open the light version');
	await tab.waitForSelector('.munich-panel');
	await draws(tab);
	const url = new URL(tab.url());
	const same = url.search === '?lite=1' && (await told(tab, 'at')) === place;
	check('opens light when the card stays away', same, tab.url());
	await small(tab, check);
	await picture('light');
};

async function small(tab: Page, check: Visit['check']): Promise<void> {
	const says = (await meter(tab)) ?? '';
	const sharp = Number(/(\d+) % resolution/.exec(says)?.[1]);
	check(
		'the light version draws few pixels, in the lowest grade',
		sharp <= 75 && says.endsWith('low'),
		says
	);
}

const light: Tour = async ({ tab, open, check, picture }) => {
	check('opens', true, `${await open('?lite=1')} ms`);
	await draws(tab);
	await small(tab, check);
	await slide(tab, 'zoom', 0);
	await until(tab, 'zoom=0&');
	await draws(tab);
	await picture('street');
	check('walks in the street', true, await meter(tab));
};

/** Without a picture there is a sentence, and the browser's own complaint is no surprise. */
const broken: Tour = async ({ tab, home, check, errors }) => {
	const says = async (what: string, line: RegExp) => {
		await tab.waitForSelector('.munich-notice:not([hidden])');
		const text = (await tab.textContent('.munich-notice')) ?? '';
		check(what, line.test(text), text);
		const odd = errors.splice(0).filter((e) => !/Failed to load|WebGL/.test(e));
		check(`${what}: nothing else breaks`, odd.length === 0, odd.join('\n'));
	};
	let away = true;
	await tab.route('**/early.bin', (r) => (away ? r.fulfill({ status: 503 }) : r.continue()));
	await tab.goto(home);
	const line = tab.locator('.munich-coming', { hasText: 'goes on by itself' });
	await line.waitFor();
	check('a net that is away: a line says so, and no card', !(await tab.$(CARD)));
	away = false;
	await tab.waitForSelector('.munich-panel', { state: 'attached' });
	check('it goes on by itself once the net is back', !(await tab.$(CARD)));
	await tab.unroute('**/early.bin');
	errors.length = 0;
	let asked = 0;
	await tab.route('**/early.bin', (r) => {
		asked++;
		return r.fulfill({ status: 404 });
	});
	await tab.goto(home);
	await says('a file of an older version', /renewed/);
	check('opens itself anew once, not for ever', asked === 2, asked);
	await tab.unroute('**/early.bin');
	await tab.route('**/munich.js', (r) => r.fulfill({ status: 404 }));
	await tab.goto(home);
	await tab.waitForSelector('.empty');
	const empty = (await tab.textContent('.empty')) ?? '';
	check('a script that does not come', /did not open/.test(empty), empty);
	errors.length = 0;
	await tab.unroute('**/munich.js');
	await tab.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: never[]) {
			return a[0] === 'webgl2' ? null : (real as (...b: never[]) => unknown).apply(this, a);
		} as typeof real;
	});
	await tab.goto(home);
	await says('a browser without WebGL 2', /cannot draw in 3D/);
};

const HAND: BrowserContextOptions = {
	...{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
	...{ hasTouch: true, isMobile: true }
};
const TOURS: Record<string, { tour: Tour; like?: BrowserContextOptions }> = {
	...{ broken: { tour: broken }, day: { tour: day }, card: { tour: card } },
	...{ light: { tour: light }, phone: { tour: phone, like: HAND } }
};
const usual = ['broken', 'day', 'card', 'phone'];

mkdirSync(out, { recursive: true });
const folder = built ?? mkdtempSync(join(tmpdir(), 'munich-visit-'));
if (!built) await buildPage(folder);
const server = serve(folder);
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
const place = { browser, home: server.url.href };
let visit: Visit | undefined;
for (const name of only.length ? only : usual) {
	const { tour, like } = TOURS[name]!;
	// Whoever has walked all day is the one whose card gives up: one city less to wait for.
	if (!visit || name !== 'card') {
		await visit?.tab.context().close();
		visit = await visitor(place, name, like);
	}
	try {
		await tour(visit);
	} catch (error) {
		visit.check('comes to its end', false, error instanceof Error ? error.message : error);
		await visit.picture('stuck').catch(() => {});
	}
	const { errors } = visit;
	visit.check('the browser reports no error', errors.length === 0, errors.splice(0).join('\n'));
}
await browser.close();
server.stop(true);
if (!built) rmSync(folder, { recursive: true });
console.log(wrong.length ? `${wrong.length} faults:\n${wrong.join('\n')}` : 'a good visit');
process.exit(wrong.length ? 1 : 0);
