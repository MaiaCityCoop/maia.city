// The boats of the Kleinhesseloher See in seconds, without the city: at their berths, out on the
// lake, and from the bench of the one you row yourself, driven by a script.
//
//   bun munich/film/boats.ts <outDir> <width> <shot> [...]
//
// A shot is a name below; `+autumn,cloudy,15` after it changes its world, `title=` before it names
// its file. eye:look:fov:hour:season:weather:second makes a new one, as in film/lake.ts.
// --only=ground,water,boats builds only these parts, --quality=low|medium|high, --photos=no|full.
//
//   bun munich/film/boats.ts /tmp/looks 960 rowing pedalling+autumn,cloudy,15
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { Quality } from '../engine/part';
import type { Photos } from '../engine/lake/shore/stage';
import type { Script, Seen } from '../engine/play/boats/solo';
import type { Season, Weather } from './types';

type V3 = [number, number, number];
type World = [hour: number, Season, Weather];
type Shot = { world: World; second: number } & ({ look: [V3, V3, number] } | { ride: Script });

const fine: World = [18, 'summer', 'clear'];
const still = (eye: V3, at: V3, fov: number, second = 5, world = fine): Shot => ({
	...{ look: [eye, at, fov], second, world }
});
const ride = (script: Script, world = fine): Shot => ({
	ride: script,
	second: script.second,
	world
});
const OUT: Script['moves'] = [
	[4, { ahead: 1 }],
	[5, { ahead: 1, side: -1 }],
	[14, { ahead: 1 }]
];

export const SHOTS: Record<string, Shot> = {
	/** Two bows over the quay, as in the photograph of May 2012. */
	bows: still([1678.3, 0.42, -2637.55], [1670, 0.8, -2636.25], 13.5),
	/** Along the pier with the rowing boats at their ropes. */
	pier: still([1669.2, 1.95, -2650.6], [1660, 0.2, -2653.2], 58),
	/** Down into a boat: benches, floorboards, oars, the water in the bilge. */
	inside: still([1661.6, 1.95, -2651.6], [1662.5, 0.05, -2654.3], 52),
	/** The row of pedal boats. */
	plastic: still([1667.2, 1.5, -2632.6], [1671.2, 0.3, -2622], 52),
	/** From the lake to the hire. */
	hire: still([1643, 1.9, -2632], [1668, 0.6, -2650], 55),
	/** Others out there. */
	lake: still([1596, 1.5, -2470], [1560, 0.4, -2500], 50, 300),
	/** A father at the oars, his child in its mother's arm. */
	family: still([1609.4, 1.45, -2508.5], [1608.25, 0.55, -2505], 36, 300),
	/** Hands on the oars in the drive, the hire falling behind. */
	rowing: ride({ berth: 1, moves: [...OUT, [0.65, { ahead: 1 }]], second: 60 }),
	/** The same boat from the side as the blades come out. */
	stroke: ride({
		...{ berth: 1, second: 60, from: [-1.6, 4.4, 1.15, 46] },
		moves: [...OUT, [1.55, { ahead: 1 }]]
	}),
	/** Pedalling, a hand on the tiller. */
	pedalling: ride({
		...{ berth: 16, second: 60 },
		moves: [
			[12, { ahead: -1 }],
			[10, { ahead: 1, side: -1 }],
			[12, { ahead: 1 }]
		]
	}),
	/** The same ride from beside the boat: the wheel throws water up behind it. */
	wheel: ride({
		...{ berth: 16, second: 60, from: [-3.2, 2.6, 1.3, 46] },
		moves: [
			[12, { ahead: -1 }],
			[10, { ahead: 1, side: -1 }],
			[12, { ahead: 1 }]
		]
	}),
	/** One foot in the boat, a hand held out. */
	entering: ride({ berth: 6, moves: [[1.3, {}]], entering: true, second: 60 })
};

const ROOT = new URL('../', import.meta.url).pathname;

function parsed(item: string): { title: string; shot: Shot } {
	const cut = item.indexOf('=');
	const [title, what] = cut > 0 ? [item.slice(0, cut), item.slice(cut + 1)] : ['', item];
	const [name = '', change] = what.split('+');
	const known = SHOTS[name];
	const world = (list: (string | undefined)[], or: World): World => [
		...([Number(list[2] || or[0]), list[0] || or[1], list[1] || or[2]] as World)
	];
	if (known) {
		const shot = { ...known, world: world(change?.split(',') ?? [], known.world) };
		return { title: title || `boats-${name}`, shot };
	}
	const [eye = '', at, fov, hour, season, weather, second] = what.split(':');
	if (!at) throw new Error(`no shot named ${name}; there are ${Object.keys(SHOTS).join(', ')}`);
	const v3 = (text: string) => text.split(',').map(Number) as V3;
	const shot = still(
		...([v3(eye), v3(at), Number(fov ?? 50), Number(second ?? 5)] as const),
		world([season, weather, hour], fine)
	);
	return { title: title || `boats-${eye.replaceAll(',', '_')}`, shot };
}

async function serve(width: number, height: number) {
	const entry = `${ROOT}engine/play/boats/solo.ts`;
	const built = await Bun.build({ entrypoints: [entry], target: 'browser' });
	if (!built.success) throw new AggregateError(built.logs, 'the boats did not build');
	const script = await built.outputs.find((o) => o.path.endsWith('.js'))!.text();
	const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/solo.js"></script>`;
	return Bun.serve({
		port: 0,
		fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/solo.js')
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
	const [out = '.', wide = '960', ...names] = args.filter((a) => !a.startsWith('--'));
	const [width, height] = [Number(wide), Math.round((Number(wide) * 9) / 16)];
	mkdirSync(out, { recursive: true });
	const todo = names.map(parsed);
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
		await tab.waitForFunction(() => 'ride' in globalThis);
		const took = await tab.evaluate(
			([w, h, only, photos]) => globalThis.lake.open(w, h, only, photos),
			[width, height, flag('only')?.split(','), (flag('photos') ?? 'quick') as Photos] as const
		);
		console.log('built in ms', JSON.stringify(took));
		for (const { title, shot } of todo) {
			await tab.evaluate(() => globalThis.ashore());
			const seen: Seen =
				'ride' in shot
					? await tab.evaluate((s) => globalThis.ride(s), shot.ride)
					: { eye: shot.look[0], look: shot.look[1], fov: shot.look[2] };
			const [hour, season, weather] = shot.world;
			const stats = await tab.evaluate(
				([s, world, second, quality]) =>
					globalThis.lake.look(s.eye, s.look, s.fov, world, second, quality),
				[seen, { hour, season, weather }, shot.second, flag('quality') as Quality] as const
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
