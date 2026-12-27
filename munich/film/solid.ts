// Holds what is drawn against what stops a walker: ghosts one walks through, walls nobody sees.
//
//   bun munich/film/solid.ts <x>,<z>[,<metres>][,<season>] ...   some squares, told on the screen
//   bun munich/film/solid.ts all|places|drawn[:<how many>[:<seed>]] <file>   the scan's own;
//        <file> gets one line of JSON for each and is gone on with if it is there already
//   bun munich/film/solid.ts lists <folder> <file> ...           both kinds of fault, worst first
//   bun munich/film/solid.ts names <x>,<z>                       what hangs in the scene there
//
// One start of the city takes minutes, a square some seconds. How it sees: film/solid/slab.ts.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { floors } from '../page/floors';
import { servable } from './browser';
import type { scan } from './solid/page';
import { drawn, PLACES, TILE, type Tile } from './solid/tiles';
import { writeLists } from './solid/told';
import type { Season } from './types';

const ROOT = new URL('../', import.meta.url).pathname;
type Page = { scan: typeof scan };

async function open() {
	const built = await Bun.build({ entrypoints: [`${ROOT}film/solid/page.ts`], target: 'browser' });
	if (!built.success) throw new AggregateError(built.logs, 'the page did not build');
	const script = await built.outputs[0]!.text();
	const page = `<!doctype html><canvas width="64" height="36"></canvas><script type="module" src="/page.js"></script>`;
	const server = Bun.serve({
		port: 0,
		idleTimeout: 255,
		fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/page.js')
				return new Response(script, { headers: { 'content-type': 'text/javascript' } });
			if (servable(path)) return new Response(Bun.file(ROOT + path.slice(1)));
			return new Response(page, { headers: { 'content-type': 'text/html' } });
		}
	});
	const installed = '/opt/pw-browsers/chromium';
	const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
	const tab = await browser.newPage();
	tab.setDefaultTimeout(0);
	tab.on('console', (m) => m.type() === 'error' && console.error('page:', m.text().slice(0, 300)));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'scan' in globalThis);
	const names = ['terrain', 'ground', 'buildings', 'props', 'streets', 'lines', 'water', 'lake'];
	const files = {
		...Object.fromEntries([...names, 'under'].map((f) => [f, `/assets/${f}.bin`])),
		stations: Object.fromEntries(floors().map((s) => [s, `/assets/under-${s}.bin`])),
		unseen: ['weather']
	} as unknown as Parameters<(typeof scan)['open']>[0];
	const bodies = await tab.evaluate((f) => (globalThis as unknown as Page).scan.open(f), files);
	console.log(`the city stands, with ${bodies} bodies`);
	return {
		names: () => tab.evaluate(() => (globalThis as unknown as Page).scan.names()),
		tile: (t: Tile, size: number) =>
			tab.evaluate(
				([x, z, s, season]) => {
					const list = (globalThis as unknown as Page).scan.tile(x, z, s, season);
					return list.map(({ cells: _, ...f }) => f);
				},
				[t.x, t.z, size, t.season ?? 'summer'] as [number, number, number, Season]
			),
		close: async () => {
			await browser.close();
			server.stop(true);
		}
	};
}

const [what = 'places', file = ''] = process.argv.slice(2);
if (what === 'lists') {
	writeLists(file, process.argv.slice(4));
	process.exit(0);
}
let page = await open();
/** A page that has died of its memory is opened again, once for each square. */
async function sure(tile: Tile) {
	try {
		return await page.tile(tile, TILE);
	} catch (error) {
		console.error(`${tile.name}: ${String(error).slice(0, 80)}, opened again`);
		await page.close();
		page = await open();
		return page.tile(tile, TILE);
	}
}
if (what === 'names') {
	const [x = 10, z = 16] = file.split(',').map(Number);
	await page.tile({ name: what, x, z }, TILE);
	console.log((await page.names()).join('\n'));
} else if (/^(all|places|drawn)/.test(what)) {
	const [kind, many = '150', seed] = what.split(':');
	const free = drawn(Number(many), seed === undefined ? undefined : Number(seed));
	// Places and drawn squares in turn, so that a run that is cut short has seen some of both.
	const both = free.flatMap((t, i) => (PLACES[i] ? [PLACES[i]!, t] : [t]));
	const every = [...both, ...PLACES.slice(free.length)];
	const list = kind === 'places' ? PLACES : kind === 'drawn' ? free : every;
	const done = new Set(
		existsSync(file)
			? readFileSync(file, 'utf8')
					.split('\n')
					.filter(Boolean)
					.map((l) => (JSON.parse(l) as { tile: Tile }).tile.name)
			: []
	);
	for (const tile of list) {
		if (done.has(tile.name)) continue;
		const start = performance.now();
		const faults = await sure(tile);
		appendFileSync(file, `${JSON.stringify({ tile, faults })}\n`);
		if (tile === list[0]) console.log((await page.names()).join('\n'));
		console.log(
			`${tile.name}: ${faults.length} faults, ${Math.round(performance.now() - start)} ms`
		);
	}
} else
	for (const item of process.argv.slice(2)) {
		const [x, z, size, season] = item.split(',');
		const tile = { name: item, x: Number(x), z: Number(z), season: season as Season };
		for (const f of await page.tile(tile, Number(size || TILE))) console.log(JSON.stringify(f));
	}
await page.close();
