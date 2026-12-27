// The people at the wave, in seconds, on the stage of film/eisbach.ts: for whoever works on them.
//
//   bun munich/film/surf.ts <outDir> <width> [--only=people,water,place] <look> [...]
//
// Looks are written as in film/eisbach.ts, or are one of the rides below, surfed by a script and seen
// from one's own eyes. People come straight from engine/play/surf, so they can be looked at before
// anybody has joined them to the place.
import { existsSync, mkdirSync } from 'node:fs';
import type { BunPlugin } from 'bun';
import { chromium } from 'playwright';
import type { EisbachStage } from '../engine/eisbach/stage';
import type { Quality } from '../engine/part';
import type { Script, Seen } from '../engine/play/surf/solo';
import { parsed } from './eisbach';

type Page = { eisbach: EisbachStage; surf: (script: Script) => Seen };
const RIDE = { from: 20, jump: 1, hands: 'calm' } as const;
/** What one sees and does oneself, one step after the other. */
export const RIDES: Record<string, Script> = {
	wait: { from: 20, long: 3 },
	jump: { ...RIDE, long: 1.62 },
	first: { ...RIDE, long: 3.6 },
	carve: { ...RIDE, long: 17 },
	fall: { ...RIDE, hands: 'right', long: 2.95 },
	under: { ...RIDE, hands: 'right', long: 4 },
	swim: { ...RIDE, hands: 'right', long: 7 },
	out: { ...RIDE, hands: 'right', long: 14 },
	seen: { ...RIDE, long: 17, outside: [2.6, -2.2, 1.2, 40] }
};
const ENGINE = new URL('../engine', import.meta.url).pathname;
const HOME = `${ENGINE}/eisbach`;

/** The place asks for ./people; here that is always the folder of the surfers. */
const own: BunPlugin = {
	name: 'surfers',
	setup(build) {
		build.onResolve({ filter: /^\.\/people$/ }, ({ importer }) =>
			importer.startsWith(`${HOME}/index.`) ? { path: `${ENGINE}/play/surf/index.ts` } : undefined
		);
	}
};
async function script(): Promise<string> {
	const built = await Bun.build({
		...{ entrypoints: [`${ENGINE}/play/surf/solo.ts`], target: 'browser', throw: false },
		plugins: [own]
	});
	if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
	return built.outputs.find((o) => o.path.endsWith('.js'))!.text();
}

async function main(args: string[]): Promise<void> {
	const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
	const [out = '.', wide = '960', ...items] = args.filter((a) => !a.startsWith('--'));
	const width = Number(wide);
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
				return new Response(Bun.file(`${ENGINE}/..${path}`));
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
		for (const item of items) {
			const [name = '', change = ''] = item.split('=').at(-1)!.split('+');
			const script = RIDES[name];
			const { title, look, aspect } = script
				? { ...parsed(`w5${change && `+${change}`}`), title: item.split('=')[0]!.split('+')[0]! }
				: parsed(item);
			const height = Math.round(width / aspect);
			await tab.setViewportSize({ width, height });
			let [eye, at, fov, hour, season, weather, second] = look;
			if (script) {
				const seen = await tab.evaluate((s) => (globalThis as unknown as Page).surf(s), script);
				[eye, at, fov, second] = [seen.eye, seen.look, seen.fov, script.from + script.long];
				if (!change) [hour, season] = [15, 'summer'];
			}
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
