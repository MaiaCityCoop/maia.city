// The Eisbach wave alone, in seconds, without opening the city: for whoever builds it.
//
//   bun munich/film/eisbach.ts <outDir> <width> [--only=water,place,people] <look> [...]
//
// A look is the name of a view below, or eye:look:fov:hour:season:weather:second with eye and look
// as x,y,z: metres east and south of Marienplatz, y metres over the stream (ZERO in the plan).
// `title=` before a look names its file; `+winter,snow,9,12` after a view changes season, weather,
// hour and second. --quality=low|medium|high, medium unless told. What is not built, or left out
// with --only, is stood in for by plain shapes.
//
//   bun munich/film/eisbach.ts /tmp/looks 960 --only=water w1 night=w4+summer,clear,23
import { existsSync, mkdirSync } from 'node:fs';
import type { BunPlugin } from 'bun';
import { chromium } from 'playwright';
import type { EisbachStage } from '../engine/eisbach/stage';
import type { Quality } from '../engine/part';
import type { Season, Weather } from './types';

type Page = { eisbach: EisbachStage };
type V3 = [number, number, number];
type Look = [eye: V3, look: V3, fov: number, hour: number, Season, Weather, second: number];
export type View = { look: Look; aspect: number; photo?: string };

/** w1 and w2 were solved from photographs, line on line; the others have no photograph beside them. */
export const VIEWS: Record<string, View> = {
	/** From beside the bridge over the shoulders of people sitting there, down to the wave. */
	w1: {
		look: [[904.4, 3.33, -671.79], [911.34, 1.62, -678.78], 30.1, 12, 'summer', 'overcast', 5],
		aspect: 4 / 3,
		photo: 'wave-may14.jpg'
	},
	/** From the end of the east wall across to the queue on the deck, the bridge at the left. */
	w2: {
		look: [[919.68, 5.15, -679.61], [910.01, 3.3, -681.39], 64.4, 12, 'autumn', 'overcast', 5],
		aspect: 3 / 2,
		photo: 'wave-nov22-4.jpg'
	},
	/** Leaning over the parapet, straight down the stream. */
	w3: {
		look: [[910.5, 5.1, -668.9], [911.5, 0.4, -683], 55, 13, 'summer', 'clear', 5],
		aspect: 3 / 2
	},
	/** From the water behind the wave, low over the foam, up to the bridge. */
	w4: {
		look: [[912.6, 1.7, -696], [911.3, 0.5, -680], 42, 17, 'summer', 'clear', 5],
		aspect: 3 / 2
	},
	/** From the kerb in the east, close to the face, on a winter morning. */
	w5: {
		look: [[918, 1.9, -683.2], [910.6, 0.1, -681.4], 48, 10, 'winter', 'clear', 5],
		aspect: 3 / 2
	}
};

const ROOT = new URL('../', import.meta.url).pathname;
const HOME = `${ROOT}engine/eisbach`;
const PARTS = ['place', 'people', 'water'];

export function parsed(item: string): { title: string; look: Look; aspect: number } {
	const cut = item.indexOf('=');
	const [title, what] = cut > 0 ? [item.slice(0, cut), item.slice(cut + 1)] : ['', item];
	const [name = '', change] = what.split('+');
	const known = VIEWS[name];
	if (known) {
		const look = [...known.look] as Look;
		const [season, weather, hour, second] = change?.split(',') ?? [];
		look[3] = Number(hour || look[3]);
		look[4] = (season || look[4]) as Season;
		look[5] = (weather || look[5]) as Weather;
		look[6] = Number(second || look[6]);
		return { title: title || name, look, aspect: known.aspect };
	}
	const [eye, at, fov, hour, season, weather, second] = what.split(':');
	if (!at) throw new Error(`no view named ${name}; there are ${Object.keys(VIEWS).join(', ')}`);
	const v3 = (text = '') => text.split(',').map(Number) as V3;
	const world = [
		Number(hour ?? 14),
		season || 'summer',
		weather || 'overcast',
		Number(second ?? 5)
	];
	return {
		title: title || 'look',
		look: [v3(eye), v3(at), Number(fov ?? 50), ...world] as Look,
		aspect: 16 / 9
	};
}

/** A part whose folder is not there, or does not build, becomes an empty module. */
const without = (absent: ReadonlySet<string>): BunPlugin => ({
	name: 'without',
	setup(build) {
		build.onResolve({ filter: /^\.\/(place|people|water)$/ }, ({ path, importer }) =>
			importer.startsWith(`${HOME}/index.`) && absent.has(path.slice(2))
				? { path, namespace: 'absent' }
				: undefined
		);
		build.onLoad({ filter: /.*/, namespace: 'absent' }, () => ({
			contents: 'export {};',
			loader: 'js'
		}));
	}
});

const bundle = (entry: string, absent: ReadonlySet<string>) =>
	Bun.build({
		...{ entrypoints: [entry], target: 'browser', throw: false },
		plugins: [without(absent)]
	});

async function script(): Promise<string> {
	const absent = new Set(PARTS.filter((p) => !existsSync(`${HOME}/${p}/index.ts`)));
	let built = await bundle(`${HOME}/stage.ts`, absent);
	if (!built.success) {
		// Somebody is in the middle of a change: find out who, and go on without that part.
		for (const part of PARTS.filter((p) => !absent.has(p))) {
			const alone = await bundle(`${HOME}/${part}/index.ts`, new Set());
			if (alone.success) continue;
			console.error(`${part} does not build:`, alone.logs.map(String).join('\n'));
			absent.add(part);
		}
		built = await bundle(`${HOME}/stage.ts`, absent);
	}
	if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
	return built.outputs.find((o) => o.path.endsWith('.js'))!.text();
}

async function main(args: string[]): Promise<void> {
	const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
	const [out = '.', wide = '960', ...items] = args.filter((a) => !a.startsWith('--'));
	const [width, todo] = [Number(wide), items.map(parsed)];
	mkdirSync(out, { recursive: true });
	const code = await script();
	const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas></canvas><script type="module" src="/stage.js"></script>`;
	const server = Bun.serve({
		port: 0,
		idleTimeout: 240,
		fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/stage.js')
				return new Response(code, { headers: { 'content-type': 'text/javascript' } });
			if (/^\/assets\/([\w-]+\/)*[\w.-]+$/.test(path) && !path.includes('..'))
				return new Response(Bun.file(ROOT + path.slice(1)));
			return new Response(page, { headers: { 'content-type': 'text/html' } });
		}
	});
	const installed = '/opt/pw-browsers/chromium';
	const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
	try {
		const tab = await browser.newPage({ viewport: { width, height: width } });
		tab.setDefaultTimeout(0);
		tab.on(
			'console',
			(m) => m.type() === 'error' && console.error('page:', m.text().slice(0, 1800))
		);
		tab.on('pageerror', (e) => console.error('page:', e.message));
		await tab.goto(server.url.href);
		await tab.waitForFunction(() => 'eisbach' in globalThis);
		const took = await tab.evaluate(
			(only) => (globalThis as unknown as Page).eisbach.open(only),
			flag('only')?.split(',')
		);
		console.log('built in ms', JSON.stringify(took));
		for (const { title, look, aspect } of todo) {
			const height = Math.round(width / aspect);
			await tab.setViewportSize({ width, height });
			const [eye, at, fov, hour, season, weather, second] = look;
			const stats = await tab.evaluate(
				({ size, args }) => {
					const { eisbach } = globalThis as unknown as Page;
					eisbach.size(...size);
					return eisbach.look(...args);
				},
				{
					size: [width, height] as [number, number],
					args: [
						...([eye, at, fov, { hour, season, weather }, second] as const),
						flag('quality') as Quality | undefined
					] as Parameters<EisbachStage['look']>
				}
			);
			const path = `${out}/${title}.jpg`;
			await tab.screenshot({ path, type: 'jpeg', quality: 92 });
			console.log(`${path} ${JSON.stringify(stats)}`);
		}
	} finally {
		await browser.close();
		server.stop(true);
	}
}

if (import.meta.main) await main(process.argv.slice(2));
