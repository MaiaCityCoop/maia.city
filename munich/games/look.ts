// Shows one game alone. Without pictures to take it serves the page, for playing by hand:
//
//   bun munich/games/look.ts <game> [port]
//   bun munich/games/look.ts <game> <outDir> <width> "<name>:<view>:<seconds>[:<acts>[:<world>]]" ...
//
// view   own  through the player's eyes, or  x,y,z>x,y,z[@lens]  from eye to look, in the place's
//        own metres (x right, y up, z to the front)
// acts   what the player does, as  f@0.5  (the key at half a second),  w@1+0.8  (ahead for 0.8 s);
//        w s a d walk, q e turn, r c look up and down, F runs; joined by commas
// world  hour,season,weather   11,summer,clear
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import type { Season, Weather } from '../film/types';
import type { Manifest } from '../modules/door/contract';
import { fileOf } from '../modules/keep';
import { playerText, quickjsFile } from '../modules/ship';
import type { Act, GameSolo, Shot } from './solo';

const ROOT = new URL('../', import.meta.url).pathname;
const HANDS: Record<string, Act['wish']> = {
	...{ f: { act: true }, w: { ahead: 1 }, s: { ahead: -1 }, a: { side: -1 }, d: { side: 1 } },
	...{ q: { turn: -0.03 }, e: { turn: 0.03 }, r: { tilt: 0.02 }, c: { tilt: -0.02 } },
	F: { ahead: 1, fast: 1 }
};

function actsOf(text: string): Act[] {
	return text
		.split(',')
		.filter(Boolean)
		.map((act) => {
			const [, hand, at, long] = /^(\w)@([\d.]+)(?:\+([\d.]+))?$/.exec(act) ?? [];
			const wish = HANDS[hand ?? ''];
			if (!wish) throw new Error(`nobody knows what ${act} is`);
			return { at: Number(at), long: Number(long ?? 0), wish };
		});
}

function shotOf(text: string): { name: string; shot: Shot } {
	const [name = '', view = 'own', seconds = '1', acts = '', world = ''] = text.split(':');
	const [hour = 11, season = 'summer', weather = 'clear'] = world.split(',').filter(Boolean);
	const [way = '', lens = '50'] = view.split('@');
	const [from, to] = way.split('>').map((p) => p.split(',').map(Number)) as unknown as [V3, V3];
	return {
		name,
		shot: {
			eye: view === 'own' ? undefined : { from, to, fov: Number(lens) },
			...{ seconds: Number(seconds), acts: actsOf(acts) },
			world: { hour: Number(hour), season: season as Season, weather: weather as Weather }
		}
	};
}
type V3 = readonly [number, number, number];

/** Serves the stage: the page, its script, and what the game fetches when somebody comes near. */
export async function serve(game: string, plays: boolean, port = 0) {
	const home = `${ROOT}games/${game}/`;
	const manifest = JSON.parse(readFileSync(`${home}manifest.json`, 'utf8')) as Manifest;
	// The file that fits the manifest, whatever its builder writes while the pictures are taken.
	const module = readFileSync(home + fileOf(game));
	const built = await Bun.build({ entrypoints: [`${ROOT}games/page.ts`], target: 'browser' });
	if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
	const [script, player] = [await built.outputs[0]!.text(), await playerText()];
	const files = { player: '/player.js', quickjs: '/quickjs.wasm', games: { [game]: '/game' } };
	const css = ['munich', 'thumbs']
		.map((f) => readFileSync(`${ROOT}ui/${f}.css`, 'utf8'))
		.join('\n');
	const page = `<!doctype html><meta name="viewport" content="width=device-width"><style>${css}
		body { margin: 0; overflow: hidden } .munich { position: relative; height: 100vh } canvas { width: 100%; height: 100% }
		</style><body><main class="munich"><canvas tabindex="0"></canvas></main>
		<script>globalThis.given = ${JSON.stringify({ manifest, files, plays })}</script>
		<script type="module" src="/stage.js"></script>`;
	const js = { headers: { 'content-type': 'text/javascript' } };
	return Bun.serve({
		port,
		idleTimeout: 240,
		fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/stage.js') return new Response(script, js);
			if (path === '/player.js') return new Response(player, js);
			if (path === '/quickjs.wasm') return new Response(Bun.file(quickjsFile()));
			if (path === '/game') return new Response(module);
			if (/^\/assets\/materials\/[\w-]+\.bin$/.test(path))
				return new Response(Bun.file(ROOT + path.slice(1)));
			return new Response(page, { headers: { 'content-type': 'text/html' } });
		}
	});
}

async function pictures(game: string, out: string, width: number, items: string[]) {
	mkdirSync(out, { recursive: true });
	const server = await serve(game, false);
	const installed = '/opt/pw-browsers/chromium';
	const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
	const height = Math.round((width * 9) / 16);
	try {
		for (const { name, shot } of items.map(shotOf)) {
			const tab = await browser.newPage({ viewport: { width, height } });
			tab.setDefaultTimeout(0);
			tab.on('console', (m) => {
				if (m.type() === 'error' || m.text().includes('the game'))
					console.error('page:', m.text().slice(0, 1500));
			});
			tab.on('pageerror', (e) => console.error('page:', e.message));
			await tab.goto(server.url.href);
			await tab.waitForFunction(() => 'solo' in globalThis);
			const told = await tab.evaluate(
				async ([w, h, s]) => {
					const { solo } = globalThis as unknown as { solo: GameSolo };
					solo.size(w, h);
					return solo.shot(s);
				},
				[width, height, shot] as const
			);
			await tab.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 92, timeout: 0 });
			console.log(name, JSON.stringify(told));
			await tab.close();
		}
	} finally {
		await browser.close();
		server.stop(true);
	}
}

if (import.meta.main) {
	const [game = 'bell', out, width = '960', ...items] = process.argv.slice(2);
	if (items.length) await pictures(game, out!, Number(width), items);
	else console.log(`play ${game} at ${(await serve(game, true, Number(out ?? 0))).url.href}`);
}
