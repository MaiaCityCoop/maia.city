// The Hackerbrücke and the tracks under it alone, without the city: for whoever builds there.
//
//   bun munich/film/hacker.ts <outDir> <width> <look> [...]
//
// A look is the name of a view below, or name:eye:look:fov:hour:season:weather[:second], eye and
// look as s,y,t in the bridge's own frame (engine/hacker/plan.ts): metres north along the bridge,
// height as the city counts it (the pavement lies at about 3.5, the rails at -3.1), metres east.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { at } from '../engine/hacker/plan';
import type { HackerSolo } from '../engine/hacker/solo';
import type { Season, Weather } from './types';

type Page = { solo: HackerSolo };
type V3 = [number, number, number];
const ROOT = new URL('../', import.meta.url).pathname;

/** The second at the end is one at which the timetable has red trains at or near the platform. */
const VIEWS: Record<string, string> = {
	/** From the western pavement along the tracks into the evening sun. */
	sunset: '12,5.3,-6.9:49.7,4.7,-39.8:62:20.3:summer:clear:260',
	/** The same with no cloud's shadow on the bridge. */
	bare: '12,5.3,-6.9:49.7,4.7,-39.8:62:20.3:summer:clear-bare:260',
	/** From the carriageway: whoever sits on the western arch, dark before the low sun. */
	gold: '52.8,4.95,1.4:58,4.75,-4.4:46:20.3:summer:clear:260',
	/** Down to the wheels of a train that waits, and the rails beside it. */
	wheels: '111.5,-1.9,-52:119.3,-2.3,-41:46:16:summer:clear:535',
	/** Where two tracks part, from the height of a man on the ballast. */
	points: '15.5,-1.5,-24:12.6,-3.2,-31:50:16:summer:clear',
	/** Over the arch's foot with everybody who sits on it. */
	feet: '64,5.4,-7:56,4.2,-1.5:50:20:summer:clear',
	/** Along the pavement: arches at the left, the railing at the right. */
	walk: '4,5.35,-6:60,4.9,-5.6:52:19.3:summer:clear',
	road: '-14,5.1,1:60,5.2,0:46:17:summer:clear',
	/** From the ballast, as a train driver sees it. */
	side: '70,-1.4,-52:92,2.2,0:58:17.5:summer:clear:535',
	far: '60,-1,-190:86,2,0:30:12:summer:clear',
	platform: '126,-1.2,-60:126,0.4,0:52:16:summer:clear:535',
	above: '-30,46,-90:84,0,6:46:18.4:summer:clear:435',
	night: '30,5.3,-6.2:80,4,-22:56:22.6:summer:clear:155',
	/** The bus station in its tubes, from the northern end of the bridge. */
	station: '128,5.3,6.4:186,5.5,90:52:17:summer:clear',
	foot: '29,5.2,-9.4:29,4.4,-2:50:16:summer:clear'
};

const [out = '.', wide = '960', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const v3 = (text: string): V3 => {
	const [s = 0, y = 0, t = 0] = text.split(',').map(Number);
	const [x, z] = at(s, t);
	return [x, y, z];
};
function parse(item: string) {
	const [title = 'look', ...own] = item.split(':');
	const view = own.length > 2 ? own : (VIEWS[title] ?? VIEWS.sunset!).split(':');
	const [eye = '', look = '', fov = '50', hour, season, weather, second = '5'] = view;
	const [h = hour, s = season] = own.length > 2 ? [] : own;
	const world = { hour: Number(h), season: s as Season, weather: weather as Weather };
	const name = own.length > 2 ? title : [title, ...own].join('-');
	return [name, v3(eye), v3(look), Number(fov), world, Number(second)] as const;
}

const built = await Bun.build({ entrypoints: [`${ROOT}engine/hacker/solo.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the bridge did not build');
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
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'solo' in globalThis);
	const quality = (process.env.QUALITY ?? 'high') as 'low' | 'medium' | 'high';
	const lap = await tab.evaluate((a) => (globalThis as unknown as Page).solo.open(...a), [
		width,
		height,
		process.env.PHOTOS !== 'no'
	] as Parameters<HackerSolo['open']>);
	console.log('built', lap);
	for (const item of looks) {
		const [title, ...rest] = parse(item);
		const { stats, picture } = await tab.evaluate(
			(a) => (globalThis as unknown as Page).solo.look(...a),
			[...rest, quality] as Parameters<HackerSolo['look']>
		);
		const path = `${out}/${title}.jpg`;
		await Bun.write(path, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(`${path} ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
