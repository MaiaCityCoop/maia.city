// The Seehaus and its beer garden alone, without the rest of the lake: for whoever builds there.
//
//   bun munich/film/seehaus.ts <outDir> <width> <look> [...]
//
// A look is the name of a view below, or name:eye:look[:fov]:hour:season:weather[:second] with eye
// and look as x,y,z: x and z in the city's metres, y over the ground or the water. The lake around
// is a quick stand-in; WITH=ground,water,trees builds those as they are at the lake, and
// WITHOUT=house,barn leaves out parts of the garden (see engine/lake/seehaus/index.ts).
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { SeehausSolo } from '../engine/lake/seehaus/solo';
import type { Season, Weather } from './types';

type Page = { solo: SeehausSolo };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;

const VIEWS: Record<string, string> = {
	/** As in a photograph: over the open gravel to the tables at the water, the sun at the left. */
	evening: '1675.6,1.65,-2551.8:1663.4,1.75,-2562.6:40:19.35:summer:clear',
	/** At one of those tables, over a mug towards the water. */
	table: '1662.6,1.25,-2559.6:1655,0.85,-2560.4:40:19:summer:clear',
	/** Under the chestnuts, along the rows to the lake. */
	shade: '1676.6,1.6,-2509.2:1662,1,-2526:46:14.5:summer:clear',
	water: '1622,1.4,-2552:1680,3,-2560:46:18.5:summer:clear',
	dusk: '1640,1.3,-2540:1668,2.2,-2548:46:21.4:summer:clear',
	noon: '1690,1.6,-2512:1662,1,-2530:50:12.5:summer:clear',
	rain: '1690,1.6,-2512:1662,1,-2530:50:15:summer:rain',
	snow: '1690,1.6,-2512:1662,1,-2530:50:14:winter:snow'
};

const [out = '.', wide = '960', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const v3 = (text: string) => text.split(',').map(Number) as V3;
function parse(item: string) {
	const [title = 'look', ...own] = item.split(':');
	const view = own.length ? own : (VIEWS[title] ?? VIEWS.evening!).split(':');
	const [eye = '', at = '', ...rest] = view;
	const fov = Number.isNaN(Number(rest[1])) ? '50' : rest.shift();
	const [hour = '18', season = 'summer', weather = 'clear', second = '5'] = rest;
	const world = { hour: Number(hour), season: season as Season, weather: weather as Weather };
	return [title, v3(eye), v3(at), Number(fov), world, Number(second)] as const;
}

const built = await Bun.build({
	entrypoints: [`${ROOT}engine/lake/seehaus/solo.ts`],
	target: 'browser'
});
if (!built.success) throw new AggregateError(built.logs, 'the beer garden did not build');
const script = await built.outputs[0]!.text();
const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/solo.js"></script>`;
const server = Bun.serve({
	port: 0,
	fetch(req) {
		const path = new URL(req.url).pathname;
		if (path === '/solo.js')
			return new Response(script, { headers: { 'content-type': 'text/javascript' } });
		// PHOTOS=no leaves the photographed materials plain and saves half a minute.
		if (process.env.PHOTOS === 'no' && path.endsWith('grown.bin'))
			return new Response('', { status: 404 });
		if (/^\/assets\/[\w/-]+\.bin$/.test(path)) return new Response(Bun.file(ROOT + path.slice(1)));
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	}
});
const installed = '/opt/pw-browsers/chromium';
// PROFILE names a folder in which the browser keeps the shaders it has translated once.
const how = {
	...(existsSync(installed) ? { executablePath: installed } : {}),
	viewport: { width, height }
};
const browser = await chromium.launchPersistentContext(process.env.PROFILE ?? '', how);
try {
	const tab = await browser.newPage();
	tab.setDefaultTimeout(0);
	const quiet = /GPU stall|404/;
	tab.on('console', (m) => quiet.test(m.text()) || console.error('page:', m.text().slice(0, 900)));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'solo' in globalThis);
	const began = performance.now();
	const took = () => `${((performance.now() - began) / 1000).toFixed(1)} s`;
	const names = (list = '') => list.split(',').filter(Boolean);
	const [real, without] = [names(process.env.WITH), names(process.env.WITHOUT)];
	const quality = (process.env.QUALITY ?? 'high') as 'low' | 'medium' | 'high';
	const plain = process.env.PHOTOS === 'no';
	const laps = await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(...a), [
		width,
		height,
		real,
		without,
		!plain
	] as Parameters<SeehausSolo['open']>);
	console.log('built', took(), laps);
	for (const item of looks) {
		const [title, ...rest] = parse(item);
		const { stats, picture } = await tab.evaluate(
			(a) => (globalThis as unknown as Page).solo.look(...a),
			[...rest, quality] as Parameters<SeehausSolo['look']>
		);
		const path = `${out}/${title}.jpg`;
		await Bun.write(path, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(`${path} ${took()} ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
