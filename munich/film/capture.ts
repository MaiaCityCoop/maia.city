// Takes stills or frames of a shot from the real engine in a headless browser.
//
//   bun munich/film/capture.ts <outDir> <width> <shot>@<second> [...]      stills
//   bun munich/film/capture.ts <outDir> <width> <shot>:<fps> [...]        every frame, for a clip
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { SERIES } from './series';
import type { stage } from './stage';

const ROOT = new URL('../', import.meta.url).pathname;
const [out = '.', wide = '1280', ...wanted] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const built = await Bun.build({ entrypoints: [`${ROOT}film/stage.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
const script = await built.outputs[0]!.text();
const css = await Bun.file(`${ROOT}film/subtitles.css`).text();
const page = `<!doctype html><style>${css}</style><body style="margin:0;position:relative;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/stage.js"></script>`;
const server = Bun.serve({
	port: 0,
	fetch(req) {
		const path = new URL(req.url).pathname;
		if (path === '/stage.js')
			return new Response(script, { headers: { 'content-type': 'text/javascript' } });
		if (path.startsWith('/assets/')) return new Response(Bun.file(ROOT + path.slice(1)));
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	}
});

type Stage = { stage: typeof stage };
// A cloud session brings its own Chromium; anywhere else Playwright's is used.
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
const tab = await browser.newPage({ viewport: { width, height } });
tab.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
tab.on('pageerror', (e) => console.error('page:', e.message));
await tab.goto(server.url.href);
await tab.waitForFunction(() => 'stage' in globalThis);
const files = Object.fromEntries(
	['terrain', 'ground', 'buildings', 'props'].map((f) => [f, `/assets/${f}.bin`])
) as Parameters<typeof stage.open>[0];
await tab.evaluate(([f, w, h]) => (globalThis as unknown as Stage).stage.open(f, w, h), [
	files,
	width,
	height
] as const);
const seconds = Object.fromEntries(SERIES.flatMap((e) => e.shots).map((s) => [s.id, s.lasts]));
const items = wanted.flatMap((item) => {
	const [shot = '', fps] = item.split(':');
	if (!fps) return [item];
	const count = Math.round((seconds[shot] ?? 0) * Number(fps));
	return Array.from({ length: count }, (_, i) => `${shot}@${(i / Number(fps)).toFixed(4)}`);
});
let frame = 0;
for (const item of items) {
	const [shot = '', at = '0'] = item.split('@');
	const start = performance.now();
	const stats = await tab.evaluate(
		([id, t]) => ({ ...(globalThis as unknown as Stage).stage.draw(id, t) }),
		[shot, Number(at)] as const
	);
	const film = items.length > wanted.length;
	const name = film ? `${out}/${String(frame++).padStart(5, '0')}.jpg` : `${out}/${shot}-${at}.jpg`;
	await tab.screenshot({ path: name, type: 'jpeg', quality: 92 });
	if (film && frame % 50) continue;
	console.log(`${name} ${JSON.stringify(stats)} ${Math.round(performance.now() - start)} ms`);
}
await browser.close();
server.stop(true);
