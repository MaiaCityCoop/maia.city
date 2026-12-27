// The Kleinhesseloher See alone, in seconds, without opening the city: for whoever builds it.
//
//   bun munich/bake/lake/index.ts                              the place, once and after changes
//   bun munich/film/lake.ts <outDir> <width> <look> [...]
//
// A look is the name of a view below, or eye:look:fov:hour:season:weather:second with eye and look
// as x,y,z: metres east and south of Marienplatz, and y metres over the ground or water there.
// `title=` before a look names its file; `+winter,snow,9` after a view changes its world.
// --only=ground,water builds only these parts (see engine/lake/parts.ts), --quality=low|medium,
// --photos=full unpacks the photographed materials at their full size, which takes most of a minute
// on a small machine; without it they are half as fine, and --photos=no leaves them out.
//
//   bun munich/film/lake.ts /tmp/looks 960 evening frost=evening+winter,clear,9
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { LakeStage } from '../engine/lake/shore/stage';
import type { Quality } from '../engine/part';
import type { Season, Weather } from './types';

type Page = { lake: LakeStage };
type V3 = [number, number, number];
type Look = [eye: V3, look: V3, fov: number, hour: number, Season, Weather, second: number];

export const VIEWS: Record<string, Look> = {
	/** From the path on the west shore, over the water to the Seehaus and the Königsinsel. */
	evening: [[1409, 1.65, -2449], [1590, 2, -2545], 52, 20, 'summer', 'clear', 5],
	/** The same water against the last sun, from the south-east bay: the still that has to pass. */
	dusk: [[1610.5, 1.62, -2378], [1500, 1.4, -2452], 46, 19.7, 'summer', 'clear', 5],
	/** At the south-east bay, with the islands behind each other. */
	south: [[1612, 1.65, -2375], [1505, 1, -2460], 55, 18.5, 'summer', 'clear', 5],
	/** Down at the bank: stones, roots, reeds and the shallow water. */
	bank: [[1620.5, 1.5, -2384], [1613.2, -0.2, -2391], 50, 17, 'summer', 'clear', 5],
	/** The boat hire with its two piers. */
	hire: [[1643, 1.9, -2632], [1668, 0.6, -2650], 55, 17, 'summer', 'clear', 5],
	/** Beer garden and Seehaus from the water. */
	garden: [[1622, 1.4, -2535], [1682, 3, -2545], 55, 18.5, 'summer', 'clear', 5],
	/** On a meadow under old trees. */
	meadow: [[1590, 1.65, -2290], [1530, 1, -2360], 55, 17, 'summer', 'clear', 5],
	/** Everything from above the south shore. */
	above: [[1500, 70, -2090], [1545, 0, -2440], 50, 17, 'summer', 'clear', 5]
};

const ROOT = new URL('../', import.meta.url).pathname;

function parsed(item: string): { title: string; look: Look } {
	const cut = item.indexOf('=');
	const [title, what] = cut > 0 ? [item.slice(0, cut), item.slice(cut + 1)] : ['', item];
	const [name = '', change] = what.split('+');
	const known = VIEWS[name];
	if (known) {
		const look = [...known] as Look;
		if (change) {
			const [season, weather, hour] = change.split(',');
			look[3] = Number(hour ?? look[3]);
			look[4] = (season || look[4]) as Season;
			look[5] = (weather || look[5]) as Weather;
		}
		return { title: title || name, look };
	}
	const [eye, at, fov, hour, season, weather, second] = what.split(':');
	const v3 = (text = '') => text.split(',').map(Number) as V3;
	if (!at) throw new Error(`no view named ${name}; there are ${Object.keys(VIEWS).join(', ')}`);
	const look: Look = [
		...([v3(eye), v3(at), Number(fov ?? 50), Number(hour ?? 17)] as [V3, V3, number, number]),
		(season || 'summer') as Season,
		(weather || 'clear') as Weather,
		Number(second ?? 5)
	];
	return { title: title || `look-${(eye ?? '').replaceAll(',', '_')}`, look };
}

async function serve(width: number, height: number) {
	const entry = `${ROOT}engine/lake/shore/stage.ts`;
	const built = await Bun.build({ entrypoints: [entry], target: 'browser' });
	if (!built.success) throw new AggregateError(built.logs, 'the lake did not build');
	const script = await built.outputs.find((o) => o.path.endsWith('.js'))!.text();
	const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/stage.js"></script>`;
	return Bun.serve({
		port: 0,
		// The pictures of the materials take longer than Bun waits by itself on a busy machine.
		idleTimeout: 240,
		fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/stage.js')
				return new Response(script, { headers: { 'content-type': 'text/javascript' } });
			if (/^\/assets\/([\w-]+\/)*[\w.-]+$/.test(path) && !path.includes('..'))
				return new Response(Bun.file(ROOT + path.slice(1)));
			return new Response(page, { headers: { 'content-type': 'text/html' } });
		}
	});
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
	const [out = '.', wide = '960', ...looks] = args.filter((a) => !a.startsWith('--'));
	const width = Number(wide);
	const height = Math.round((width * 9) / 16);
	mkdirSync(out, { recursive: true });
	const todo = looks.map(parsed);
	const server = await serve(width, height);
	const installed = '/opt/pw-browsers/chromium';
	const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
	try {
		const tab = await browser.newPage({ viewport: { width, height } });
		tab.setDefaultTimeout(0);
		tab.on(
			'console',
			(m) => ['error', 'log'].includes(m.type()) && console.error('page:', m.text())
		);
		tab.on('pageerror', (e) => console.error('page:', e.message));
		await tab.goto(server.url.href);
		await tab.waitForFunction(() => 'lake' in globalThis);
		const only = flag('only')?.split(',');
		const took = await tab.evaluate((a) => (globalThis as unknown as Page).lake.open(...a), [
			width,
			height,
			only,
			flag('photos') ?? 'quick'
		] as Parameters<LakeStage['open']>);
		console.log('built in ms', JSON.stringify(took));
		for (const { title, look } of todo) {
			const [eye, at, fov, hour, season, weather, second] = look;
			const stats = await tab.evaluate((a) => (globalThis as unknown as Page).lake.look(...a), [
				eye,
				at,
				fov,
				{ hour, season, weather },
				second,
				flag('quality') as Quality
			] as Parameters<LakeStage['look']>);
			const path = `${out}/${title}.jpg`;
			await tab.screenshot({ path, type: 'jpeg', quality: 92 });
			console.log(`${path} ${JSON.stringify(stats)}`);
		}
	} finally {
		await browser.close();
		server.stop(true);
	}
}
