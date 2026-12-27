// The fair as its visitor sees it: from a bench in a tent with one's own litre, on foot through the
// door, or from the seat of a ride.
//
//   bun munich/film/bench.ts <outDir> <width> <shots.json>
//
// The file holds a list of shots with a name each: engine/wiesn/visit/solo.ts says what is in one.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { WiesnSolo } from '../engine/wiesn/solo';
import type { Shot } from '../engine/wiesn/visit/solo';

type Shown = ReturnType<WiesnSolo['look']> & { blur: number };
type Page = { solo: WiesnSolo; shoot(shot: Shot): Shown };
const ROOT = new URL('../', import.meta.url).pathname;
const [out = '.', wide = '960', file = ''] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });
const shots = (await Bun.file(file).json()) as (Shot & { name: string })[];

const entry = `${ROOT}engine/wiesn/visit/solo.ts`;
const built = await Bun.build({ entrypoints: [entry], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the fair did not build');
const script = await built.outputs[0]!.text();
const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/solo.js"></script>`;
const server = Bun.serve({
	port: 0,
	fetch(req) {
		const path = new URL(req.url).pathname;
		if (path === '/solo.js')
			return new Response(script, { headers: { 'content-type': 'text/javascript' } });
		if (/^\/assets\/[\w/-]+\.bin$/.test(path)) return new Response(Bun.file(ROOT + path.slice(1)));
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	}
});
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const tab = await browser.newPage({ viewport: { width, height } });
	tab.setDefaultTimeout(0);
	tab.on(
		'console',
		(m) => /GPU stall|404/.test(m.text()) || console.error('page:', m.text().slice(0, 1800))
	);
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'shoot' in globalThis);
	const began = performance.now();
	const took = () => `${((performance.now() - began) / 1000).toFixed(1)} s`;
	await tab.evaluate(
		([w, h]) => (globalThis as unknown as Page).solo.open(w!, h!, true),
		[width, height]
	);
	console.log('built', took());
	for (const { name, ...shot } of shots)
		try {
			const { stats, picture, blur } = await tab.evaluate(
				(s) => (globalThis as unknown as Page).shoot(s),
				shot
			);
			const path = `${out}/${name}.jpg`;
			await Bun.write(path, Buffer.from(picture.split(',')[1]!, 'base64'));
			console.log(`${path} ${took()} blur ${blur.toFixed(2)} ${JSON.stringify(stats)}`);
		} catch (error) {
			console.error(name, String(error).slice(0, 900));
		}
} finally {
	await browser.close();
	server.stop(true);
}
