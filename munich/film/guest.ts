// The body of the one who looks, alone on a small stage, in seconds: for whoever builds it.
//
//   bun munich/film/guest.ts <outDir> <width> <look> [...]
//
// A look is the name of a view below; `+winter,snow,9` after it changes its world. `@24` after the
// name looks through a longer lens, `title=` before it names the file. The views at the end are on
// the real Kleinhesseloher See, one to a call: a boat that has left its jetty is gone.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { GuestStage, Shot } from '../engine/guest/body/stage';
import type { Voyage } from '../engine/guest/body/voyage';
import type { Season, Weather } from './types';

type Look = Shot | Voyage;
type Page = { guest: GuestStage };
const SUMMER = { hour: 16, season: 'summer', weather: 'clear' } as const;

/** A hand alone, an arm's length away: fingers to the left or right, palm or back to the eye. */
const near = (hold: Shot['hold'], turn: Shot['turn'], hour = 16): Shot => ({
	eye: [0.2, 1.62, -0.03],
	look: [hold ? 0.2 + (turn![2] < 0 ? -0.1 : 0.1) : 0.2, 1.395, -0.36],
	fov: 34,
	world: { ...SUMMER, hour },
	hold,
	turn
});

export const VIEWS: Record<string, Shot> = {
	/** From outside, which nobody ever is: only to see whether the clothes sit. */
	front: { eye: [-0.9, 1.5, -2.6], look: [0, 0.9, 0], fov: 45, world: SUMMER },
	feet: { eye: [0, 1.7, -0.1], look: [0, 0, -0.35], fov: 24, world: SUMMER },
	side: {
		eye: [2.6, 1.1, -3.3],
		look: [0, 0.9, -3.3],
		fov: 45,
		world: SUMMER,
		scene: 'walk',
		second: 2.36
	},
	runner: {
		eye: [2.8, 1.1, -8.6],
		look: [0, 0.9, -8.6],
		fov: 45,
		world: SUMMER,
		scene: 'run',
		second: 2.15
	},
	sitter: { eye: [2.2, 1.2, -0.9], look: [0, 0.7, -0.1], fov: 45, world: SUMMER, scene: 'bench' },
	rower: {
		eye: [2.0, 1.3, -1.9],
		look: [0, 0.6, -0.3],
		fov: 45,
		world: SUMMER,
		scene: 'oars',
		second: 2.9
	},
	rider: { eye: [2.2, 1.4, -1.5], look: [0, 0.8, 0.1], fov: 45, world: SUMMER, scene: 'bike' },
	/** Out of one's own eyes. */
	down: { fov: 62, world: SUMMER, scene: 'stand', head: [0, -74] },
	walk: { fov: 62, world: SUMMER, scene: 'walk', second: 2.3, head: [0, -45] },
	run: { fov: 62, world: SUMMER, scene: 'run', second: 2.2, head: [0, -36] },
	pole: { fov: 62, world: SUMMER, scene: 'pole', head: [25, -28] },
	button: { fov: 62, world: SUMMER, scene: 'button', head: [14, -22] },
	stairs: { fov: 62, world: SUMMER, scene: 'stairs', second: 3.4, head: [20, -40] },
	kerb: { fov: 62, world: SUMMER, scene: 'kerb', head: [25, -8] },
	wave: { fov: 62, world: SUMMER, scene: 'wave', head: [5, 0] },
	bench: { fov: 62, world: SUMMER, scene: 'bench', head: [0, -48] },
	benchfeet: { fov: 20, world: SUMMER, scene: 'bench', head: [0, -56] },
	bike: { fov: 62, world: SUMMER, scene: 'bike', head: [0, -22] },
	/** Behind the rider of a motorcycle, and the same from beside the road. */
	pillion: { fov: 62, world: SUMMER, scene: 'pillion', head: [0, -34] },
	waist: { fov: 62, world: SUMMER, scene: 'pillion', head: [-14, -66] },
	pair: {
		...{ eye: [-2.6, 1.5, -0.4], look: [0, 0.95, 0.1], fov: 42 },
		...{ world: SUMMER, scene: 'pillion' }
	},
	oars: { fov: 62, world: SUMMER, scene: 'oars', second: 2.9, head: [0, -28] },
	grip: { fov: 26, world: SUMMER, scene: 'oars', second: 2.9, head: [27, -38] },
	grip2: { fov: 26, world: SUMMER, scene: 'oars', second: 2.9, head: [27, -38], turned: 120 },
	gunwale: { fov: 62, world: SUMMER, scene: 'gunwale', head: [50, -48] },
	/** Oneself, faintly: in a window at night, in a puddle, and in the cold. */
	glass: {
		...{ fov: 62, scene: 'glass', head: [0, -4] },
		world: { hour: 22, season: 'autumn', weather: 'clear' }
	},
	puddle: {
		...{ fov: 62, scene: 'puddle', head: [0, -76] },
		world: { hour: 11, season: 'autumn', weather: 'rain' }
	},
	breath: {
		...{ fov: 62, scene: 'stand', second: 3.2, head: [0, -4] },
		world: { hour: 8.4, season: 'winter', weather: 'clear' }
	},
	/** The back of an open hand in the afternoon sun, and its palm. */
	back: near('laid', [90, 0, 40]),
	palm: near('rest', [90, 0, -40]),
	fist: near('fist', [90, 0, 40]),
	/** Other people: old and pale, young and dark with painted nails, freckled in the evening. */
	older: {
		...near('laid', [90, 0, 40]),
		self: { brown: 0.06, age: 81, freckles: 0.5, broad: 0.93 }
	},
	darker: {
		...near('laid', [90, 0, 40]),
		self: { brown: 1.5, age: 27, polish: 1, polishR: 0.42, polishG: 0.03, polishB: 0.05 }
	},
	palms: { ...near('rest', [90, 0, -40]), self: { brown: 1.5, age: 27, broad: 1.08 } },
	/** From the back, fingers up, against the sun: light comes through. */
	glow: {
		...near('spread', [180, 90, 0]),
		eye: [0.23, 1.45, -0.8],
		look: [0.2, 1.49, -0.35],
		world: { hour: 12.2, season: 'winter', weather: 'clear' }
	}
};

/** Out of one's own eyes on the lake: from the jetty into a boat, and out on the water. */
const EVENING = { hour: 18.5, season: 'summer', weather: 'clear' } as const;
export const VOYAGES: Record<string, Voyage> = {
	/** At the oars, looking down at one's own hands and knees, and up over the stern. */
	rowing: {
		...{ boat: 'rowboat', head: [0, -24], fov: 62, world: EVENING },
		acts: [
			[3.4, {}],
			[14, { ahead: 1 }]
		]
	},
	/** The right hand on its oar, close. */
	oar: {
		...{ boat: 'rowboat', head: [27, -38], fov: 26, world: EVENING },
		acts: [
			[3.4, {}],
			[14, { ahead: 1 }]
		]
	},
	/** Hands on the wheel or the tiller of a pedal boat, feet on the pedals. */
	pedalling: {
		...{ boat: 'pedalo', head: [-18, -44], fov: 62, world: EVENING },
		acts: [
			[3.4, {}],
			[9, { ahead: -1 }],
			[9, { ahead: 1, side: 0.6 }]
		]
	},
	/** In the stern of a boat somebody else rows, a hand on the edge. */
	guest: {
		...{ boat: 'crew', head: [38, -30], fov: 62, world: EVENING },
		acts: [
			[3.4, {}],
			[16, {}]
		]
	}
};

function parsed(item: string): { title: string; shot: Look } {
	const cut = item.indexOf('=');
	const [title, what] = cut > 0 ? [item.slice(0, cut), item.slice(cut + 1)] : ['', item];
	const [looks = '', change] = what.split('+');
	const [name = '', fov] = looks.split('@');
	const known = VIEWS[name] ?? VOYAGES[name];
	const all = Object.keys({ ...VIEWS, ...VOYAGES }).join(', ');
	if (!known) throw new Error(`no view named ${name}; there are ${all}`);
	const [season, weather, hour] = (change ?? '').split(',');
	const world = {
		hour: Number(hour || known.world.hour),
		season: (season || known.world.season) as Season,
		weather: (weather || known.world.weather) as Weather
	};
	return { title: title || name, shot: { ...known, world, fov: Number(fov ?? known.fov) } };
}

const ROOT = new URL('../', import.meta.url).pathname;

async function serve(width: number, height: number, which: 'stage' | 'voyage') {
	const entry = `${ROOT}engine/guest/body/${which}.ts`;
	const built = await Bun.build({ entrypoints: [entry], target: 'browser' });
	if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
	const script = await built.outputs.find((o) => o.path.endsWith('.js'))!.text();
	const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/stage.js"></script>`;
	return Bun.serve({
		port: 0,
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
	const [out = '.', wide = '640', ...looks] = process.argv.slice(2);
	const width = Number(wide);
	const height = Math.round((width * 9) / 16);
	mkdirSync(out, { recursive: true });
	const todo = looks.map(parsed);
	const lake = todo.some(({ shot }) => 'boat' in shot);
	const server = await serve(width, height, lake ? 'voyage' : 'stage');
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
		await tab.waitForFunction(() => 'guest' in globalThis);
		const took = await tab.evaluate(
			([w, h]) => (globalThis as unknown as Page).guest.open(w!, h!),
			[width, height]
		);
		console.log('built in ms', JSON.stringify(took));
		for (const { title, shot } of todo) {
			const stats = await tab.evaluate(
				(s) => (globalThis as unknown as Page).guest.look(s as Shot),
				shot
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
