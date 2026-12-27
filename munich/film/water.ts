// Rivers, streams and lakes alone, in seconds, without opening the city: for whoever builds them.
//
//   bun munich/bake/water/index.ts                             the water, once and after changes
//   bun munich/film/water.ts <outDir> <width> <look> [...]
//
// A look is the name of a view below, or eye:look:fov:hour:season:weather:second with eye and look
// as x,y,z: metres east and south of Marienplatz, and y metres over the water or else the land.
// `title=` before a look names its file; `+winter,snow,9` after a view changes its world.
// --with=trees,bridges says what stands around it (all of it unless told), --quality=low|medium.
//
//   bun munich/film/water.ts /tmp/looks 960 --with=trees wave flood=isar+autumn,storm,15
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { Quality } from '../engine/part';
import type { WaterStage } from '../engine/water/solo';
import type { Season, Weather } from './types';

type Page = { water: WaterStage };
type V3 = [number, number, number];
type Look = [eye: V3, look: V3, fov: number, hour: number, Season, Weather, second: number];

export const VIEWS: Record<string, Look> = {
	/** The Eisbach wave from the east bank, where everybody stands and watches. */
	wave: [[917.9, 1.9, -675.2], [907.5, -0.2, -683], 64, 13, 'summer', 'clear', 5],
	/** The same wave straight on, low over the foam, looking up to the bridge. */
	surf: [[911.6, 1.5, -697], [911.2, 0.5, -680], 45, 12, 'summer', 'clear', 5],
	/** On the gravel of the Kleine Isar, looking down the river. */
	gravel: [[607, 1.7, 988], [700, -1, 915], 60, 11, 'summer', 'clear', 5],
	/** Standing in the shallows, looking down at the stones. */
	pebbles: [[619, 1.6, 972], [628, 0, 962], 58, 13, 'summer', 'clear', 5],
	/** From the innere Ludwigsbrücke up the dammed Große Isar, with the museum's wall. */
	museum: [[730, 5.5, 606], [590, 0, 745], 50, 10, 'summer', 'clear', 5],
	/** The long sill at the Wehrsteg, from the gravel below it. */
	weir: [[968, 1.7, 392], [925, 0.8, 352], 60, 15, 'summer', 'clear', 5],
	/** The Kleinhesseloher See from its south-east bay. */
	lake: [[1612, 1.65, -2375], [1505, 0.5, -2460], 55, 18.5, 'summer', 'clear', 5],
	/** The river from the sky, as the camera falls towards it. */
	above: [[420, 420, 1500], [560, 0, 780], 45, 14, 'summer', 'clear', 5]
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
			const [season, weather, hour, second] = change.split(',');
			look[3] = Number(hour || look[3]);
			look[4] = (season || look[4]) as Season;
			look[5] = (weather || look[5]) as Weather;
			look[6] = Number(second || look[6]);
		}
		return { title: title || name, look };
	}
	const [eye, at, fov, hour, season, weather, second] = what.split(':');
	if (!at) throw new Error(`no view named ${name}; there are ${Object.keys(VIEWS).join(', ')}`);
	const v3 = (text = '') => text.split(',').map(Number) as V3;
	const world = [Number(hour ?? 14), season || 'summer', weather || 'clear', Number(second ?? 5)];
	return { title: title || 'look', look: [v3(eye), v3(at), Number(fov ?? 50), ...world] as Look };
}

async function main(args: string[]): Promise<void> {
	const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
	const [out = '.', wide = '960', ...items] = args.filter((a) => !a.startsWith('--'));
	const width = Number(wide);
	const height = Math.round((width * 9) / 16);
	mkdirSync(out, { recursive: true });
	const entry = `${ROOT}engine/water/solo.ts`;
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
			if (/^\/assets\/[\w/-]+\.bin$/.test(path))
				return new Response(Bun.file(ROOT + path.slice(1)));
			return new Response(page, { headers: { 'content-type': 'text/html' } });
		}
	});
	const installed = '/opt/pw-browsers/chromium';
	const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
	try {
		const tab = await browser.newPage({ viewport: { width, height } });
		tab.on(
			'console',
			(m) => m.type() === 'error' && console.error('page:', m.text().slice(0, 1800))
		);
		tab.on('pageerror', (e) => console.error('page:', e.message));
		await tab.goto(server.url.href);
		await tab.waitForFunction(() => 'water' in globalThis);
		const around = (flag('with') ?? 'trees,bridges').split(',');
		const took = await tab.evaluate(
			(a) => (globalThis as unknown as Page).water.open(a[0], a[1], a[2]),
			[width, height, around] as const
		);
		console.log(`built ${JSON.stringify(took)}`);
		for (const { title, look } of items.map(parsed)) {
			const [eye, at, fov, hour, season, weather, second] = look;
			const stats = await tab.evaluate((a) => (globalThis as unknown as Page).water.look(...a), [
				...([eye, at, fov, { hour, season, weather }, second] as const),
				flag('quality') as Quality | undefined
			] as Parameters<WaterStage['look']>);
			await tab.screenshot({ path: `${out}/${title}.jpg`, type: 'jpeg', quality: 92, timeout: 0 });
			console.log(`${out}/${title}.jpg ${JSON.stringify(stats)}`);
		}
	} finally {
		await browser.close();
		server.stop(true);
	}
}

if (import.meta.main) await main(process.argv.slice(2));
