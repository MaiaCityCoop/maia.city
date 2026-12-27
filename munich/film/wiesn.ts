// The Theresienwiese and its fair alone, without the city: for whoever builds there.
//
//   bun munich/film/wiesn.ts <outDir> <width> <look> [...]
//
// A look is the name of a view below, or name:eye:look:fov:hour:season:weather[:second[:on|off]]
// with eye and look as a,y,b in the field's own metres (engine/wiesn/site.ts): a to the east of the
// central street, b to the south of the statue's street, y over the ground. The last word opens
// or closes the fair whatever the season is. PHOTOS=no leaves the ground plain and is faster.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { WiesnSolo } from '../engine/wiesn/solo';
import type { Season, Weather } from './types';

type Page = { solo: WiesnSolo };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;

const VIEWS: Record<string, string> = {
	/** Eye level in the central street, late afternoon. */
	street: '-3,1.65,-352:2,5.2,-250:52:16.6:autumn:clear',
	/** The way from the central street to the statue. */
	statue: '30,1.65,4:-190,16,0:44:16.2:autumn:clear',
	/** From the statue's stairs over the whole field. */
	stairs: '-181,1.7,3:60,-2,-30:62:17:autumn:clear',
	hall: '-131,1.7,2.4:-197,15.5,0:50:11:autumn:clear',
	air: '330,210,330:20,0,-110:44:17:autumn:clear',
	wheel: '150,1.7,60:190,24,134:58:21:autumn:clear',
	night: '-3,1.65,-352:2,5.2,-250:52:21.5:autumn:clear',
	rain: '-3,1.65,-352:2,4,-250:52:21:autumn:rain',
	tent: '-6,1.65,-150:21,7,-170:60:16:autumn:clear',
	booth: '4,1.65,-228:14,2.2,-217:50:16:autumn:clear',
	empty: '-181,1.7,3:60,-2,-30:62:15:summer:clear:5:off'
};

const [out = '.', wide = '960', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const v3 = (text: string) => text.split(',').map(Number) as V3;
function parse(item: string) {
	const [title = 'street', ...own] = item.split(':');
	const view = own.length ? own : (VIEWS[title] ?? VIEWS.street!).split(':');
	const [eye = '', at = '', fov = '50', hour = '16', season = 'autumn', weather = 'clear'] = view;
	const world = { hour: Number(hour), season: season as Season, weather: weather as Weather };
	return [title, v3(eye), v3(at), Number(fov), world, Number(view[6] ?? 5), view[7] ?? ''] as const;
}

const built = await Bun.build({ entrypoints: [`${ROOT}engine/wiesn/solo.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the field did not build');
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
		(m) => /GPU stall|404/.test(m.text()) || console.error('page:', m.text().slice(0, 1500))
	);
	tab.on('pageerror', (e) => console.error('page:', e.message));
	// PEOPLE=measured or grown: which body they have, as in film/browser.ts.
	const { PEOPLE } = process.env;
	await tab.goto(server.url.href + (PEOPLE ? `?people=${PEOPLE}` : ''));
	await tab.waitForFunction(() => 'solo' in globalThis);
	const began = performance.now();
	const took = () => `${((performance.now() - began) / 1000).toFixed(1)} s`;
	await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(...a), [
		width,
		height,
		process.env.PHOTOS !== 'no'
	] as Parameters<WiesnSolo['open']>);
	console.log('built', took());
	const quality = process.env.QUALITY ?? 'high';
	for (const item of looks) {
		const [title, eye, at, fov, world, second, fair] = parse(item);
		const { stats, picture } = await tab.evaluate(
			(a) => (globalThis as unknown as Page).solo.look(...a),
			[eye, at, fov, world, second, quality, fair] as Parameters<WiesnSolo['look']>
		);
		const path = `${out}/${title}.jpg`;
		await Bun.write(path, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(`${path} ${took()} ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
