// One room alone, in seconds, without opening the city: for whoever builds it.
//
//   bun munich/bake/rooms/index.ts [--quick] <room>             its light, once and after changes
//   bun munich/film/room.ts <outDir> <width> <room> <look> [...]
//
// A look is name:eye:at[:fov]:hour:season:weather[:second], with eye and at as x,y,z in the room's
// own metres: the origin is the floor in the main door, -z leads in, +x is on the right.
//
//   bun munich/film/room.ts /tmp/looks 960 test nave:0,1.7,-1:0,4,-30:62:11:summer:clear
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { V3 } from '../engine/rooms/contract';
import type { Solo } from '../engine/rooms/solo';
import type { Season, Weather } from './types';

type Page = { solo: Solo };
const ROOT = new URL('../', import.meta.url).pathname;
const [out = '.', wide = '960', name = 'test', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
if (!existsSync(`${ROOT}assets/room-${name}.bin`))
	throw new Error(`bake its light first: bun munich/bake/rooms/index.ts --quick ${name}`);
mkdirSync(out, { recursive: true });

const built = await Bun.build({ entrypoints: [`${ROOT}engine/rooms/solo.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the room did not build');
const script = await built.outputs[0]!.text();
const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/solo.js"></script>`;
const server = Bun.serve({
	port: 0,
	fetch(req) {
		const path = new URL(req.url).pathname;
		if (path === '/solo.js')
			return new Response(script, { headers: { 'content-type': 'text/javascript' } });
		if (/^\/assets\/[\w-]+\.bin$/.test(path)) return new Response(Bun.file(ROOT + path.slice(1)));
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	}
});
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const tab = await browser.newPage({ viewport: { width, height } });
	tab.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'solo' in globalThis);
	await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(a[0], a[1], a[2]), [
		name,
		width,
		height
	] as const);
	for (const item of looks) {
		const [title, eye = '', at = '', ...rest] = item.split(':');
		const fov =
			Number.isNaN(Number(rest[2])) && !Number.isNaN(Number(rest[1])) ? rest.shift() : '62';
		const [hour, season, weather, second = '5'] = rest;
		const v3 = (text: string) => text.split(',').map(Number) as V3;
		const { picture, stats } = await tab.evaluate(
			(a) => (globalThis as unknown as Page).solo.look(...a),
			[
				v3(eye),
				v3(at),
				Number(fov),
				{ hour: Number(hour), season: season as Season, weather: weather as Weather },
				Number(second)
			] as Parameters<Solo['look']>
		);
		await Bun.write(`${out}/${title}.jpg`, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(`${out}/${title}.jpg ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
