// One hall of the festival alone, from inside or through its door: for whoever builds or fills it.
//
//   bun munich/film/tent.ts <outDir> <width> <hall> <look> [...]
//
// `hall` is the beginning or a part of a tent's name. A look is the name of a view below, or
// name:eye:look:fov:hour[:second[:weather]] with eye and look as x,y,z in the hall's own metres
// (engine/wiesn/inside/measure.ts): x across, y up, z = 0 at the painted front, minus inwards.
// name@hall shows a view in another hall than the first. GUESTS=<file.ts> is a module whose export `peopled` fills the hall. QUALITY=low|medium|high.
// TENT=no leaves out the canvas as it is seen from outside.
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import type { HallSolo } from '../engine/wiesn/inside/solo';
import type { Weather } from './types';

type Page = { solo: HallSolo };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;

const VIEWS: Record<string, string> = {
	/** Standing in the middle aisle, towards the bandstand. */
	aisle: '0.6,1.68,-10:-0.4,2.7,-40:64:15',
	evening: '0.6,1.68,-10:-0.4,2.7,-40:64:21',
	/** From the balcony over the whole hall. */
	balcony: '-22.6,4.75,-18:6,1.6,-48:66:15',
	balconynight: '-22.6,4.75,-18:6,1.6,-48:66:21',
	/** Through the door from the street. */
	door: '1.2,1.68,9:-0.3,2.6,-14:46:21',
	doorday: '1.2,1.68,9:-0.3,2.6,-14:46:15',
	/** From inside back to the bright day. */
	out: '1,1.68,-24:0.4,2.4,0:58:15',
	table: '-3.2,1.55,-14.2:-4.6,0.75,-16.5:50:15',
	bar: '17.2,1.68,-34:25,1.5,-41:60:21',
	kitchen: '-5,1.68,-66:-7,1.5,-80:62:21',
	box: '18.6,1.68,-22:27,1.2,-20:62:15',
	up: '4,1.68,-22:-2,11,-36:70:15',
	gallery: '3,4.75,-79:-1,3.4,-30:64:21'
};

const [out = '.', wide = '960', name = 'hirsch', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const v3 = (text: string) => text.split(',').map(Number) as V3;
function parse(item: string) {
	const [title = 'aisle', ...own] = item.split(':');
	const [known = 'aisle', hall = name] = title.split('@');
	const view = own.length ? own : (VIEWS[known] ?? VIEWS.aisle!).split(':');
	const [eye = '', at = '', fov = '60', hour = '15', second = '5', weather = 'clear'] = view;
	const world = { hour: Number(hour), season: 'autumn' as const, weather: weather as Weather };
	return [title, hall, v3(eye), v3(at), Number(fov), world, Number(second)] as const;
}

const solo = `${ROOT}engine/wiesn/inside/solo.ts`;
const filled = process.env.GUESTS ? resolve(process.env.GUESTS) : null;
const entry = `${ROOT}engine/wiesn/inside/.solo-entry.ts`;
const code = filled
	? `import { guests } from ${JSON.stringify(solo)};\nimport { peopled } from ${JSON.stringify(filled)};\nguests.make = peopled;`
	: `import ${JSON.stringify(solo)};`;
const built = await Bun.build({
	entrypoints: [entry],
	files: { [entry]: code },
	target: 'browser'
});
if (!built.success) throw new AggregateError(built.logs, 'the hall did not build');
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
		(m) => /GPU stall|404/.test(m.text()) || console.error('page:', m.text().slice(0, 2500))
	);
	tab.on('pageerror', (e) => console.error('page:', e.message));
	// PEOPLE=measured or grown: which body they have, as in film/browser.ts.
	const { PEOPLE } = process.env;
	await tab.goto(server.url.href + (PEOPLE ? `?people=${PEOPLE}` : ''));
	await tab.waitForFunction(() => 'solo' in globalThis);
	const began = performance.now();
	const took = () => `${((performance.now() - began) / 1000).toFixed(1)} s`;
	const first: Parameters<HallSolo['open']> = [name, width, height, process.env.TENT !== 'no'];
	const full = await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(...a), first);
	console.log(full, took());
	const quality = process.env.QUALITY ?? 'high';
	for (const item of looks) {
		const [title, hall, eye, at, fov, world, second] = parse(item);
		const { stats, picture } = await tab.evaluate(
			(a) => (globalThis as unknown as Page).solo.look(...a),
			[hall, eye, at, fov, world, second, quality] as Parameters<HallSolo['look']>
		);
		const path = `${out}/${title}.jpg`;
		await Bun.write(path, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(`${path} ${took()} ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
