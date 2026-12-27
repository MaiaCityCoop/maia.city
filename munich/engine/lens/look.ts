// The film camera tried on the real city, before and after from the same place.
//
//   bun munich/engine/lens/look.ts <outDir> <width> <look> [...]
//
// A look is the name of a view below: `rain` is filmed, `rain-` is the same place and second without
// the film camera, `rain@6` another second of the shot. `=` after a name draws it twice with another
// one in between and says whether both came out alike, pixel for pixel. A filmed picture that is
// black over more than 8 parts in 100 is a fault, and the run ends as one.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { DATA } from '../../versions';
import { VIEWS } from './views';
import type { lensStage } from './stage';

type Page = { lens: typeof lensStage };
/** The share of a picture that may lie under 0.02 of white. */
const BLACK = 0.08;
const ROOT = new URL('../../', import.meta.url).pathname;

async function serve(width: number, height: number) {
	const entrypoints = [`${ROOT}engine/lens/stage.ts`];
	const built = await Bun.build({ entrypoints, target: 'browser' });
	if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
	const script = await built.outputs.find((o) => o.path.endsWith('.js'))!.text();
	const page = `<!doctype html><body style="margin:0;overflow:hidden"><canvas width="${width}" height="${height}"></canvas><script type="module" src="/stage.js"></script>`;
	return Bun.serve({
		port: 0,
		idleTimeout: 240,
		fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/stage.js')
				return new Response(script, { headers: { 'content-type': 'text/javascript' } });
			if (/^\/(assets|versions\/data)\/([\w-]+\/)*[\w-]+\.bin$/.test(path))
				return new Response(Bun.file(ROOT + path.slice(1)));
			return new Response(page, { headers: { 'content-type': 'text/html' } });
		}
	});
}

const [out = '.', wide = '960', ...looks] = process.argv.slice(2);
const width = Number(wide);
const height = Math.round((width * 9) / 16);
mkdirSync(out, { recursive: true });
const server = await serve(width, height);
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const tab = await browser.newPage({ viewport: { width, height } });
	tab.setDefaultTimeout(0);
	tab.on('console', (m) => m.type() === 'error' && console.error('page:', m.text().slice(0, 1500)));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'lens' in globalThis);
	const names = ['terrain', 'ground', 'buildings', 'props', 'streets', 'lines'];
	const files = {
		...Object.fromEntries(names.map((f) => [f, `/assets/${f}.bin`])),
		kept: Object.fromEntries(DATA.map((d) => [d, `/versions/data/${d}.bin`]))
	} as unknown as Parameters<Page['lens']['open']>[0];
	const start = performance.now();
	await tab.evaluate(([f, w, h]) => (globalThis as unknown as Page).lens.open(f, w, h), [
		files,
		width,
		height
	] as const);
	console.log(`opened in ${Math.round(performance.now() - start)} ms`);
	const take = (name: string, second: number, filmed: boolean) => {
		const view = VIEWS[name];
		if (!view) throw new Error(`no view named ${name}; there are ${Object.keys(VIEWS).join(', ')}`);
		return tab.evaluate((a) => (globalThis as unknown as Page).lens.take(...a), [
			view.shot,
			second,
			view.time + second,
			filmed
		] as Parameters<Page['lens']['take']>);
	};
	for (const look of looks) {
		const [, name = '', at, sign] = /^([\w]+)(?:@([\d.]+))?([-=]?)$/.exec(look) ?? [];
		const second = Number(at ?? VIEWS[name]?.second ?? 0);
		const first = await take(name, second, sign !== '-');
		const path = `${out}/${look.replace(/-$/, '-before').replace(/=$/, '')}.jpg`;
		await tab.screenshot({ path, type: 'jpeg', quality: 93 });
		console.log(`${path} ${JSON.stringify(first)}`);
		if (sign !== '-' && first.black > BLACK) {
			console.error(`${look} is too dark: ${first.black} of it is black`);
			process.exitCode = 1;
		}
		if (sign !== '=') continue;
		await take(name, second + 1.7, false);
		const again = await take(name, second, true);
		console.log(`the same second again: ${again.print === first.print ? 'the same' : 'ANOTHER'}`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
