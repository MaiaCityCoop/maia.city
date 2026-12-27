// What stands along the water, alone and in seconds: for whoever builds a bridge or a house there.
//
//   bun munich/film/riverside.ts <outDir> <width> [--bare] <look> [...]
//
// A look is name:eye:at:fov:hour:season:weather[:second], with eye and at as x,y,z in metres east,
// up and south of Marienplatz, y counted from the water, the land or the bridge below. --bare
// leaves out the trees.
//
//   bun munich/film/riverside.ts /tmp/looks 960 ludwig:700,1.7,540:760,2,600:50:11:summer:clear
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { Solo } from '../engine/riverside/solo';
import type { Season, Weather } from './types';

type Page = { solo: Solo };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;
const bare = process.argv.includes('--bare');
const [out = '.', wide = '960', ...looks] = process.argv.slice(2).filter((a) => a !== '--bare');
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const entry = `${ROOT}engine/riverside/solo.ts`;
const built = await Bun.build({ entrypoints: [entry], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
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
		width,
		height,
		bare
	] as const);
	for (const item of looks) {
		const [title, eye = '', at = '', fov, hour, season, weather, second = '5'] = item.split(':');
		const v3 = (text: string) => text.split(',').map(Number) as V3;
		const stats = await tab.evaluate((a) => (globalThis as unknown as Page).solo.look(...a), [
			v3(eye),
			v3(at),
			Number(fov),
			{ hour: Number(hour), season: season as Season, weather: weather as Weather },
			Number(second)
		] as Parameters<Solo['look']>);
		await tab.screenshot({ path: `${out}/${title}.jpg`, type: 'jpeg', quality: 92, timeout: 0 });
		console.log(`${out}/${title}.jpg ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
