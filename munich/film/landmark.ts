// A famous building alone, between its plain neighbours: for whoever models one.
//
//   bun munich/film/landmark.ts <outDir> <width> <names> <look> [...]
//
// Names are the beginnings of model names, joined by '+' (Justizpalast+Karlstor). A look is
//   title:eye:look:fov[:hour[:season[:weather]]]
// eye and look as x,y,z in the city's metres (x east, z south, y over the ground below it).
// QUALITY=low|medium|high.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { LandmarkSolo } from '../engine/landmarks/solo';
import type { Season, Weather } from './types';

type Page = { solo: LandmarkSolo };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;

const [out = '.', wide = '960', names = '', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const point = (text = '') => text.split(',').map(Number) as V3;
function parse(item: string) {
	const [title = 'look', eye, look, fov = '50', hour = '15', season = 'summer', weather = 'clear'] =
		item.split(':');
	const world = { hour: Number(hour), season: season as Season, weather: weather as Weather };
	return [title, point(eye), point(look), Number(fov), world] as const;
}

const built = await Bun.build({
	entrypoints: [`${ROOT}engine/landmarks/solo.ts`],
	target: 'browser'
});
if (!built.success) throw new AggregateError(built.logs, 'the studio did not build');
const script = await built.outputs[0]!.text();
const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/solo.js"></script>`;
const server = Bun.serve({
	port: 0,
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
	const quiet = /GPU stall|404/;
	tab.on('console', (m) => quiet.test(m.text()) || console.error('page:', m.text().slice(0, 1500)));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'solo' in globalThis);
	const quality = (process.env.QUALITY ?? 'high') as 'low' | 'medium' | 'high';
	const lap = await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(...a), [
		width,
		height,
		names.split('+')
	] as Parameters<LandmarkSolo['open']>);
	console.log('built', lap);
	for (const item of looks) {
		const [title, eye, look, fov, world] = parse(item);
		const { stats, picture } = await tab.evaluate(
			(a) => (globalThis as unknown as Page).solo.look(...a),
			[eye, look, fov, world, 5, quality] as Parameters<LandmarkSolo['look']>
		);
		const path = `${out}/${title}.jpg`;
		await Bun.write(path, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(`${path} ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
