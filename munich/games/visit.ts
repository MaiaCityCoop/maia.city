// Shows a game where it stands in the whole city, played with real keys on the real page. It takes
// minutes; games/look.ts shows the game alone in seconds.
//
//   bun munich/games/visit.ts <game> <outDir> <width> "<name>:<x>,<z>,<look>[,<up>]:<acts>[:<world>]" ...
//
// x and z are metres of the game's own place, look and up degrees (0 looks to its back). acts come
// one after the other: f the key, w2 ahead for two seconds, also a s d q e, and 3 waits three
// seconds, p40/60 clicks at so many hundredths of the picture. A picture is taken before the first
// and after the last. world: 11,summer,clear
// A game that is not on the list yet is put on it for this page alone; at=x,z before the first item
// sets it somewhere else in the city.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import type { Season, Weather } from '../film/types';
import type { Manifest } from '../modules/door/contract';
import { fileOf } from '../modules/keep';
import { toCity } from '../modules/play/place';
import { buildPage } from '../page/build';
import { writeAddress } from '../ui/address';

const ROOT = new URL('../', import.meta.url).pathname;
const DEGREE = Math.PI / 180;

/** The stand-alone page with this game on its list, wherever its manifest or `at` puts it. */
async function pageWith(it: Manifest, out: string): Promise<void> {
	await buildPage(out);
	const list = `export const EXAMPLES = []; export const GAMES = [${JSON.stringify(it)}];`;
	const built = await Bun.build({
		entrypoints: [`${ROOT}page/main.ts`],
		target: 'browser',
		plugins: [
			{
				name: 'one game',
				setup(build) {
					const own = { filter: /modules\/list\.ts$/ };
					build.onLoad(own, () => ({ loader: 'ts', contents: list }));
				}
			}
		]
	});
	if (!built.success) throw new AggregateError(built.logs, 'the page did not build');
	const script = (await built.outputs[0]!.text()).replaceAll(/(\.\.\/)+assets\//g, 'assets/');
	writeFileSync(`${out}/munich.js`, script);
	const to = it.runs === 'wasm' ? 'wasm' : 'js.txt';
	cpSync(`${ROOT}games/${it.name}/${fileOf(it.name)}`, `${out}/assets/modules/${it.name}.${to}`);
}

/** What stands on the screen: the key's hint and the game's own board. */
const told = (tab: Page) =>
	tab.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('.munich-game, .munich-hint.there')]
			.filter((box) => !box.hidden)
			.map((box) => [...box.children].map((part) => part.textContent).join(' '))
			.join(' | ')
	);

async function acts(tab: Page, list: string): Promise<void> {
	for (const act of list.split(',').filter(Boolean)) {
		const [, right, down] = /^p(\d+)\/(\d+)$/.exec(act) ?? [];
		if (right) {
			const { width, height } = tab.viewportSize()!;
			await tab.mouse.click((Number(right) / 100) * width, (Number(down) / 100) * height);
			await Bun.sleep(1500);
			console.log(`  ${act}: ${await told(tab)}`);
			continue;
		}
		const [, hand = '', long = '0'] = /^([a-z]?)([\d.]*)$/.exec(act) ?? [];
		if (hand) await tab.keyboard.down(`Key${hand.toUpperCase()}`);
		await Bun.sleep(Math.max(Number(long) * 1000, 300));
		if (hand) await tab.keyboard.up(`Key${hand.toUpperCase()}`);
		// So slow a picture as here may take a while to show what the key has done.
		await Bun.sleep(1500);
		console.log(`  ${act}: ${await told(tab)}`);
	}
}

async function visit(
	tab: Page,
	url: string,
	it: Manifest,
	item: string,
	out: string,
	asked: string[]
) {
	const before = asked.length;
	const [name = '', spot = '', list = '', world = ''] = item.split(':');
	const [x = 0, z = 0, look = 0, up = 0] = spot.split(',').map(Number);
	const [hour = 11, season = 'summer', weather = 'clear'] = world.split(',').filter(Boolean);
	const view = { ...toCity(it.place, x, z), zoom: 0, tilt: up * DEGREE };
	const light = { hour: Number(hour), season: season as Season, weather: weather as Weather };
	await tab.goto('about:blank');
	await tab.goto(url + writeAddress({ ...view, yaw: it.place.turn + look * DEGREE }, light));
	const says = it.join?.says ?? '';
	// Without a word of its own a game is there some seconds after its file has been fetched.
	const there = async () =>
		says
			? (await told(tab)).includes(says)
			: asked.slice(before).some((path) => path.includes(it.name));
	for (let i = 0; i < 200 && !(await there()); i++) await Bun.sleep(1500);
	if (!says) await Bun.sleep(15_000);
	console.log(`${name}: ${await told(tab)}`);
	const picture = (end: string) =>
		tab.screenshot({ path: `${out}/${name}${end}.jpg`, type: 'jpeg', quality: 92, timeout: 0 });
	await picture('');
	await acts(tab, list);
	if (list) await picture('-after');
}

if (import.meta.main) {
	const [game = '', out = '', width = '960', ...rest] = process.argv.slice(2);
	const at = rest[0]?.startsWith('at=') ? rest.shift()!.slice(3).split(',').map(Number) : null;
	const own = (await Bun.file(`${ROOT}games/${game}/manifest.json`).json()) as Manifest;
	const place = { ...own.place, at: (at ?? own.place.at) as [number, number] };
	const it: Manifest = { ...own, place };
	mkdirSync(out, { recursive: true });
	const home = mkdtempSync(join(tmpdir(), 'munich-visit-'));
	await pageWith(it, home);
	const asked: string[] = [];
	const server = Bun.serve({
		port: 0,
		idleTimeout: 240,
		fetch(req) {
			const path = new URL(req.url).pathname;
			if (path.includes('modules')) asked.push(path);
			return new Response(Bun.file(home + (path === '/' ? '/index.html' : path)));
		}
	});
	const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
	try {
		const size = { width: Number(width), height: Math.round((Number(width) * 9) / 16) };
		const tab = await browser.newPage({ viewport: size });
		tab.setDefaultTimeout(0);
		tab.on('pageerror', (e) => console.error('page:', e.message));
		tab.on('console', (m) => {
			if (m.type() === 'error' || m.text().includes('the game')) console.error('page:', m.text());
		});
		for (const item of rest) await visit(tab, server.url.href, it, item, out, asked);
		console.log('fetched for it:', [...new Set(asked)].join(' '));
	} finally {
		await browser.close();
		server.stop(true);
		rmSync(home, { recursive: true, force: true });
	}
}
