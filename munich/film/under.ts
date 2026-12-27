// One station alone, in seconds, without opening the city: for whoever builds it.
//
//   bun munich/bake/under/light.ts [--full] <floor>             its light, once and after changes
//   bun munich/film/under.ts <outDir> <width> <station> <look> [...]
//
// A station is a floor (marienplatz-4), a platform (marienplatz-u) or a folder (marienplatz).
// A look is name:eye:at[:fov]:hour:season:weather[:second]. Eye and at are x,y,z: with a track
// before them (u36-south/3.2,1.65,-20) metres right of the track, over the platform, and ahead of
// the platform's middle; without one the room's own metres, on the floor named before them
// (marienplatz-1/40,1.65,-38) or on the first. `second` is the clock of the trains;
// `+12` means twelve seconds after the next train on the look's track has stopped, `+-6` six
// before. With `u36-south@2/` one is on board that train: metres left, up and ahead in the body
// two behind the first.
//
//   bun munich/film/under.ts /tmp/looks 960 marienplatz-u edge:u36-south/-3,1.65,-40:-2.4,1.5,0:18:summer:clear:+4
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import type { V3 } from '../engine/rooms/contract';
import type { Solo } from '../engine/under/solo';
import type { Season, Weather } from './types';

type Page = { solo: Solo };
const ROOT = new URL('../', import.meta.url).pathname;
const [out = '.', wide = '960', station = 'marienplatz-u', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });

const built = await Bun.build({ entrypoints: [`${ROOT}engine/under/solo.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the station did not build');
const script = await built.outputs[0]!.text();
const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/solo.js"></script>`;
const server = Bun.serve({
	port: 0,
	fetch(req) {
		const path = new URL(req.url).pathname;
		if (path === '/solo.js')
			return new Response(script, { headers: { 'content-type': 'text/javascript' } });
		if (/^\/assets\/[\w-]+\.bin$/.test(path)) return new Response(Bun.file(ROOT + path.slice(1)));
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	}
});

const v3 = (text: string) => text.split(',').map(Number) as V3;
/** The parts of a look; the field of view and the second may be left out. */
function parse(item: string) {
	const [title = 'look', eye = '', at = '', ...rest] = item.split(':');
	const [on, own] = eye.includes('/') ? eye.split('/') : [undefined, eye];
	const [track, body] = on?.split('@') ?? [];
	const fov = Number.isNaN(Number(rest[2])) && !Number.isNaN(Number(rest[1])) ? rest.shift() : '62';
	const [hour = '12', season = 'summer', weather = 'clear', second = '5'] = rest;
	const world = { hour: Number(hour), season: season as Season, weather: weather as Weather };
	// A floor ends in its number, a track never does.
	const from = /\d$/.test(track ?? '')
		? { station: track! }
		: { station, track, body: body ? Number(body) : undefined };
	return { title, from, eye: v3(own!), at: v3(at), fov: Number(fov), world, second };
}

const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const tab = await browser.newPage({ viewport: { width, height } });
	tab.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'solo' in globalThis);
	const floors = await tab.evaluate(
		(a) => (globalThis as unknown as Page).solo.open(a[0], a[1], a[2]),
		[[station!, ...looks.map((l) => parse(l).from.station!)], width, height] as const
	);
	console.log(`floors: ${floors.join(', ')}`);
	for (const { title, from, eye, at, fov, world, second } of looks.map(parse)) {
		const when = second.startsWith('+')
			? (await tab.evaluate((a) => (globalThis as unknown as Page).solo.next(...a), [
					...([from.track!, from.station, 3600, world.hour] as const)
				] as Parameters<Solo['next']>)) + Number(second.slice(1))
			: Number(second);
		const stats = await tab.evaluate((a) => (globalThis as unknown as Page).solo.look(...a), [
			...([from, eye, at, fov, world, when] as const)
		] as Parameters<Solo['look']>);
		// A busy machine without a graphics card may need longer than Playwright's usual half minute.
		await tab.screenshot({ path: `${out}/${title}.jpg`, type: 'jpeg', quality: 92, timeout: 0 });
		console.log(`${out}/${title}.jpg ${JSON.stringify(stats)}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
