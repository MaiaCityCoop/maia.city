// The grass alone, in seconds, without opening the city: for whoever works on it.
//
//   bun munich/film/meadow.ts <outDir> <width> <look> [...]
//
// A look is name:eye:at:fov:hour:season:weather[:second[:quality[:ground]]], with eye and at as
// x,y,z in metres from the meadow's middle, y over the ground. 'ground' leaves the blades out,
// 'overdraw' in its place counts how often the grass paints a pixel. --open leaves the trees out
// and --plain the photographs, which saves half the time each.
//
//   bun munich/film/meadow.ts /tmp/looks 960 evening:0,1.7,0:-4,0.9,-14:50:19.5:summer:clear
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { Solo } from '../engine/meadow/solo';
import type { Quality } from '../engine/part';
import type { Season, Weather } from './types';

type Page = { solo: Solo };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;
const args = process.argv.slice(2);
const planted = !args.includes('--open');
const photos = !args.includes('--plain');
const [out = '.', wide = '960', ...looks] = args.filter((a) => !a.startsWith('--'));
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const built = await Bun.build({ entrypoints: [`${ROOT}engine/meadow/solo.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the meadow did not build');
const script = await built.outputs[0]!.text();
const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/solo.js"></script>`;
const server = Bun.serve({
	port: 0,
	fetch(req) {
		const path = new URL(req.url).pathname;
		if (path === '/solo.js')
			return new Response(script, { headers: { 'content-type': 'text/javascript' } });
		if (path === '/assets/materials/grown.bin') return new Response(Bun.file(ROOT + path.slice(1)));
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	}
});
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const tab = await browser.newPage({ viewport: { width, height } });
	// Many work on this machine at once; waiting is no error.
	tab.setDefaultTimeout(0);
	tab.on('console', (m) => m.type() === 'error' && console.error('page:', m.text().slice(0, 3000)));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'solo' in globalThis);
	await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(...a), [
		width,
		height,
		planted,
		photos
	] as const);
	for (const item of looks) {
		const [title, eye = '', at = '', fov, hour, season, weather, second = '5', quality, what] =
			item.split(':');
		const v3 = (text: string) => text.split(',').map(Number) as V3;
		const stats = await tab.evaluate((a) => (globalThis as unknown as Page).solo.look(...a), [
			v3(eye),
			v3(at),
			Number(fov),
			{ hour: Number(hour), season: season as Season, weather: weather as Weather },
			Number(second),
			(quality || 'high') as Quality,
			what || 'all'
		] as Parameters<Solo['look']>);
		await tab.screenshot({ path: `${out}/${title}.jpg`, type: 'jpeg', quality: 92 });
		console.log(`${out}/${title}.jpg ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
