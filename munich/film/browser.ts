// Opens the stage in a headless browser: the real engine on the baked map, ready to be told what
// to draw. The capture tools share it.
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { DATA } from '../versions';
import type { stage } from './stage';
import type { Layer, Shot } from './types';

type Stage = { stage: typeof stage };
type Door = typeof stage;
const ROOT = new URL('../', import.meta.url).pathname;

/** The baked files a page may fetch; nothing else leaves the disk. */
export const servable = (path: string): boolean =>
	/^\/(assets(\/materials)?|versions\/data)\/[\w-]+\.bin$/.test(path);

async function serve(width: number, height: number) {
	const built = await Bun.build({ entrypoints: [`${ROOT}film/stage.ts`], target: 'browser' });
	if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
	const script = await built.outputs[0]!.text();
	const css = await Bun.file(`${ROOT}film/subtitles.css`).text();
	const page = `<!doctype html><style>${css}</style><body style="margin:0;position:relative;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/stage.js"></script>`;
	return Bun.serve({
		port: 0,
		// The page is busy building for longer than the ten seconds a server waits by itself.
		idleTimeout: 255,
		fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/stage.js')
				return new Response(script, { headers: { 'content-type': 'text/javascript' } });
			if (servable(path)) return new Response(Bun.file(ROOT + path.slice(1)));
			return new Response(page, { headers: { 'content-type': 'text/html' } });
		}
	});
}

type Needs = { lake?: boolean; unseen?: readonly Layer[] };

/**
 * `lake` false leaves the lake and all that lives on it unbuilt: a quarter of the wait. `unseen`
 * names the layers no picture will show; they are not built either.
 */
export async function openStage(width: number, { lake = true, unseen = [] }: Needs = {}) {
	const height = Math.round((width * 9) / 16);
	const server = await serve(width, height);
	// A cloud session brings its own Chromium; anywhere else Playwright's is used.
	const installed = '/opt/pw-browsers/chromium';
	const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
	const tab = await browser.newPage({ viewport: { width, height } });
	tab.on(
		'console',
		(m) =>
			(m.type() === 'error' || m.text().includes('materials stay plain')) &&
			console.error('page:', m.text())
	);
	tab.on('pageerror', (e) => console.error('page:', e.message));
	// PEOPLE=measured or grown: which body the people of this film have (people/measured/switch.ts).
	const { PEOPLE } = process.env;
	await tab.goto(server.url.href + (PEOPLE ? `?people=${PEOPLE}` : ''));
	await tab.waitForFunction(() => 'stage' in globalThis);
	const names = ['terrain', 'ground', 'buildings', 'props', 'streets', 'lines', 'water'];
	if (lake) names.push('lake');
	const files = {
		...Object.fromEntries(names.map((f) => [f, `/assets/${f}.bin`])),
		kept: Object.fromEntries(DATA.map((d) => [d, `/versions/data/${d}.bin`])),
		unseen
	};
	await tab.evaluate(([f, w, h]) => (globalThis as unknown as Stage).stage.open(f, w, h), [
		files as unknown as Parameters<Door['open']>[0],
		width,
		height
	] as const);
	return {
		shot: (shot: string | Shot, seconds: number) =>
			tab.evaluate(
				async ([s, t]) => ({ ...(await (globalThis as unknown as Stage).stage.draw(s, t)) }),
				[shot, seconds] as const
			),
		look: (...args: Parameters<Door['look']>) =>
			tab.evaluate((a) => ({ ...(globalThis as unknown as Stage).stage.look(...a) }), args),
		save: (path: string) =>
			tab.screenshot({
				path,
				timeout: 0,
				...(path.endsWith('.png') ? {} : { type: 'jpeg', quality: 92 })
			}),
		close: async () => {
			await browser.close();
			server.stop(true);
		}
	};
}
