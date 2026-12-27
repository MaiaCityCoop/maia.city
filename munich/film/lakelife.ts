// Birds and people of the lake alone, on a plain meadow, in seconds: for whoever works on them.
//
//   bun munich/film/lakelife.ts <outDir> <width> <look> [...]
//
// A look is name:eye:at:fov:hour:season:weather:second:sitters. Eye and at are x,y,z in metres;
// sitters are joined by "+", each kind,doing,x,z,turn[,fineness]: turn 0 looks north (-z), 90 east.
//
//   bun munich/film/lakelife.ts /tmp/looks 960 \
//     goose:1.6,0.6,0:0,0.4,0:35:18:summer:clear:3:greylag,stand,0,0,0+greylag,graze,-1,0.6,40
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { Look, Sitter, Stage } from '../engine/lake/life/stage';
import type { Season, Weather } from './types';

type Page = { life: Stage };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;
const [out = '.', wide = '960', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const built = await Bun.build({
	entrypoints: [`${ROOT}engine/lake/life/stage.ts`],
	target: 'browser'
});
if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
const script = await built.outputs[0]!.text();
const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/life.js"></script>`;
const server = Bun.serve({
	port: 0,
	fetch: (req) =>
		new URL(req.url).pathname === '/life.js'
			? new Response(script, { headers: { 'content-type': 'text/javascript' } })
			: new Response(page, { headers: { 'content-type': 'text/html' } })
});

const v3 = (text = '') => text.split(',').map(Number) as V3;
function parse(item: string) {
	const [name, eye, at, fov, hour, season, weather, second, who = ''] = item.split(':');
	const world = { hour: Number(hour), season: season as Season, weather: weather as Weather };
	const look: Look = { eye: v3(eye), at: v3(at), fov: Number(fov), world, second: Number(second) };
	const sitters: Sitter[] = who
		.split('+')
		.filter(Boolean)
		.map((s) => {
			const [kind = '', doing = 'stand', x = 0, z = 0, turn = 0, fine = 0] = s.split(',');
			const [a, b, c, d] = [x, z, turn, fine].map(Number) as [number, number, number, number];
			return { kind, doing, x: a, z: b, turn: c, fine: d };
		});
	return { name, look, sitters };
}

const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const tab = await browser.newPage({ viewport: { width, height } });
	tab.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'life' in globalThis);
	await tab.evaluate(([w, h]) => (globalThis as unknown as Page).life.size(w, h), [
		width,
		height
	] as const);
	console.log(
		JSON.stringify(await tab.evaluate(() => (globalThis as unknown as Page).life.triangles()))
	);
	for (const { name, look, sitters } of looks.map(parse)) {
		const stats = await tab.evaluate(([l, s]) => (globalThis as unknown as Page).life.look(l, s), [
			look,
			sitters
		] as const);
		await tab.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 92 });
		console.log(`${out}/${name}.jpg ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
