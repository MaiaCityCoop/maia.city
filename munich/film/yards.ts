// Gateways and yards of one block or a few, without the rest of the city: for whoever builds there.
//
//   bun munich/film/yards.ts <outDir> <width> <look> [...]
//
// A look is name:<way>.<view>:hour:season:weather[:second] with a way's number (engine/yards/plan.ts)
// and a view of the list below, or name:x,z,yaw[,tilt]:hour:season:weather for any other place.
// All ways and places of one call should lie near each other: only the houses around them are built.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { heightField } from '../city/height';
import { waysIn } from '../engine/yards/plan';
import type { View, YardSolo } from '../engine/yards/solo';
import { asset } from '../gates/read';
import type { World } from './types';

type Page = { solo: YardSolo };
const ROOT = new URL('../', import.meta.url).pathname;

/** Metres in from the street's mouth, to the right, over the ground; negative is out in the street. */
const VIEWS: Record<string, (length: number) => View> = {
	street: () => ({ eye: [-10, 2.6, 1.65], to: [0, 0, 1.75], fov: 46 }),
	front: () => ({ eye: [-7, 0.3, 1.65], to: [2, 0, 1.6], fov: 50 }),
	near: () => ({ eye: [-3.2, 1.3, 1.65], to: [1.5, -0.4, 1.5], fov: 62 }),
	in: (l) => ({ eye: [0.8, 0.2, 1.65], to: [l, 0, 1.5], fov: 62 }),
	middle: (l) => ({ eye: [l * 0.4, 0.15, 1.65], to: [l + 6, 0, 1.5], fov: 62 }),
	wall: (l) => ({ eye: [l * 0.25, 0.7, 1.6], to: [l * 0.6, -1.1, 1.35], fov: 62 }),
	back: (l) => ({ eye: [l * 0.6, 0.15, 1.65], to: [-6, 0, 1.5], fov: 62 }),
	yard: (l) => ({ eye: [l + 6, -1.2, 1.65], to: [l - 2, 0, 1.6], fov: 55 }),
	deep: (l) => ({ eye: [l + 4, 0.8, 1.65], to: [l + 20, 0, 2.2], fov: 62 })
};

const [out = '.', wide = '960', ...looks] = process.argv.slice(2);
const [width, height] = [Number(wide), Math.round((Number(wide) * 9) / 16)];
mkdirSync(out, { recursive: true });

type Terrain = Parameters<typeof heightField>[0];
const terrain = asset<Terrain>('terrain');
const land = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
const ways = waysIn(asset('buildings').arrays, land);
const parsed = looks.map((item) => {
	const [name = 'look', at = '0.street', hour, season, weather, second = '5'] = item.split(':');
	const world = {
		hour: Number(hour ?? 11),
		season: season ?? 'summer',
		weather: weather ?? 'clear'
	};
	const [id = '', view = ''] = at.split('.');
	const named = VIEWS[view] && !at.includes(',');
	const own = at.split(',').map(Number) as [number, number, number, number];
	const way = named ? Number(id) : ([own[0], own[1], own[2], own[3] || 0] as typeof own);
	const seen = named
		? VIEWS[view]!(ways[Number(id)]!.length)
		: { eye: [0, 0, 1.65], to: [0, 0, 0], fov: 60 };
	const place = named ? ways[Number(id)]!.from : [own[0], own[1]];
	return { name, way, seen: seen as View, world: world as World, second: Number(second), place };
});

const built = await Bun.build({ entrypoints: [`${ROOT}engine/yards/solo.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the yards did not build');
const script = await built.outputs[0]!.text();
const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/solo.js"></script>`;
const server = Bun.serve({
	port: 0,
	idleTimeout: 255,
	fetch(req) {
		const path = new URL(req.url).pathname;
		if (path === '/solo.js')
			return new Response(script, { headers: { 'content-type': 'text/javascript' } });
		if (/^\/assets\/[\w/-]+\.bin$/.test(path)) return new Response(Bun.file(ROOT + path.slice(1)));
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	}
});
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const tab = await browser.newPage({ viewport: { width, height } });
	tab.setDefaultTimeout(0);
	tab.on(
		'console',
		(m) => /GPU stall|404/.test(m.text()) || console.error('page:', m.text().slice(0, 2500))
	);
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'solo' in globalThis);
	const opened = [width, height, parsed.map((p) => p.place)] as Parameters<YardSolo['open']>;
	console.log(await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(...a), opened));
	for (const { name, way, seen, world, second } of parsed) {
		const { stats, picture } = await tab.evaluate(
			(a) => (globalThis as unknown as Page).solo.look(...a),
			[way, seen, world, second] as Parameters<YardSolo['look']>
		);
		await Bun.write(`${out}/${name}.jpg`, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(`${out}/${name}.jpg ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
