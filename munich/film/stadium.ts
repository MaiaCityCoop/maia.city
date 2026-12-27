// The stadium on Grünwalder Straße alone, without the city: for whoever builds there.
//
//   bun munich/film/stadium.ts <outDir> <width> <look> [...]
//
// A look is the name of a view below, name-hour-season-weather to change its world, or
// name:eye:look:fov:hour:season:weather[:second], eye and look as x,y,z in the stadium's own metres
// (engine/stadium/plan.ts): origin in the middle of the pitch, x along it to the east, z across it
// to the main stand in the south, y over the grass. An eye may be a seat too: main/6/57 is stand,
// row and place. QUALITY=low|medium|high, PHOTOS=no.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { EYES, place, standOf } from '../engine/stadium/plan/places';
import type { StadiumSolo } from '../engine/stadium/solo';
import type { Season, Weather } from './types';

type Page = { solo: StadiumSolo };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;

const VIEWS: Record<string, string> = {
	/** From a seat in the middle of the main stand on a sunny afternoon. */
	seat: 'main/7/60:0,1,-8:62:15.5:summer:clear',
	/** From the top of the west curve at dusk, the masts lit. */
	curve: '-81,14.6,12:20,0,-2:62:21.4:summer:clear',
	/** From the street, at the gates. */
	street: '92.5,1.7,-29:84,2.5,-13:60:10.5:summer:clear',
	air: '-140,95,150:0,0,0:42:16:summer:clear',
	/** In rain at night, from the walk behind the eastern goal. */
	rain: '58.5,1.75,36:-20,2,-10:58:22.5:autumn:rain',
	/** On the grass, eye to eye with the players. */
	grass: '-30,1.7,14:52,2,-4:52:16:summer:clear',
	/** On the steps of the west curve. */
	steps: '-57.5,5.2,18:-20,1,-10:60:16:summer:clear',
	/** In the long stand, over the seats to the main stand. */
	long: 'long/12/60:0,2,30:64:11:summer:clear',
	/** Behind the west curve. */
	back: '-97,1.7,30:-78,6,-6:66:15:summer:clear',
	goal: '-47,1.6,5:-54,1.2,0:54:16:summer:clear',
	/** Close to steps, seats and rails. */
	near: 'long/8/40:8,3,-60:40:15:summer:clear'
};

const [out = '.', wide = '960', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

function eyeOf(text: string): V3 {
	const [stand, row, n] = text.split('/');
	if (!row) return text.split(',').map(Number) as V3;
	for (let k = Number(n); k < Number(n) + 9; k++) {
		const p = place(standOf(stand as 'main'), Number(row), k);
		if (p) return [p.x, p.y + EYES[p.kind], p.z];
	}
	throw new Error(`no place at ${text}`);
}
function parse(item: string) {
	const [title = 'look', ...own] = item.split(':');
	const [name = 'seat', hourTo, seasonTo, weatherTo] = title.split('-');
	const view = own.length > 2 ? own : (VIEWS[name] ?? VIEWS.seat!).split(':');
	const [eye = '', look = '', fov = '50', hour, season, weather, second = '5'] = view;
	const world = {
		hour: Number(hourTo ?? hour),
		season: (seasonTo ?? season) as Season,
		weather: (weatherTo ?? weather) as Weather
	};
	return [title, eyeOf(eye), eyeOf(look), Number(fov), world, Number(second)] as const;
}

const built = await Bun.build({
	entrypoints: [`${ROOT}engine/stadium/solo.ts`],
	target: 'browser'
});
if (!built.success) throw new AggregateError(built.logs, 'the stadium did not build');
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
const browser = await chromium.launchPersistentContext(process.env.PROFILE ?? '', {
	...(existsSync(installed) ? { executablePath: installed } : {}),
	viewport: { width, height }
});
try {
	const tab = await browser.newPage();
	tab.setDefaultTimeout(0);
	const quiet = /GPU stall|404/;
	tab.on('console', (m) => quiet.test(m.text()) || console.error('page:', m.text().slice(0, 1500)));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	// PEOPLE=measured or grown: which body they have, as in film/browser.ts.
	const { PEOPLE } = process.env;
	await tab.goto(server.url.href + (PEOPLE ? `?people=${PEOPLE}` : ''));
	await tab.waitForFunction(() => 'solo' in globalThis);
	const quality = (process.env.QUALITY ?? 'high') as 'low' | 'medium' | 'high';
	const lap = await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(...a), [
		width,
		height,
		process.env.PHOTOS !== 'no'
	] as Parameters<StadiumSolo['open']>);
	console.log('built', lap);
	for (const item of looks) {
		const [title, ...rest] = parse(item);
		const { stats, picture } = await tab.evaluate(
			(a) => (globalThis as unknown as Page).solo.look(...a),
			[...rest, quality] as Parameters<StadiumSolo['look']>
		);
		const path = `${out}/${title}.jpg`;
		await Bun.write(path, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(`${path} ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
