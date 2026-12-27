// Pictures of the library, and how long it takes to open: the real page in a headless browser.
//
//   bun munich/film/library.ts <outDir> <width>[x<height>] <look> [...]
//
// A look is a name and the part of the address behind the #, which says all of a view:
//   wall=            red=?find=red          lime=trees.species.lime?hour=19&season=autumn
// `~cars` at the end of a wall's look puts the pointer on the first tile of that name.
// --looks=4 takes fewer looks for a picture than the page does, --scale=0.5 draws half the pixels,
// --dark, --touch, --wait=60 (seconds).
//
//   bun munich/film/library.ts /tmp/looks 480 wall= lime=trees.species.lime
import { existsSync, mkdirSync } from 'node:fs';
import { type BunPlugin, Glob } from 'bun';
import { chromium, type Page } from 'playwright';
import type { Gallery } from '../library/view/gallery';
import type { Library } from '../library/view/open';

const ROOT = new URL('../', import.meta.url).pathname;
const args = process.argv.slice(2);
const flag = (name: string) =>
	args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`))?.replace(/^[^=]*=?/, '');
const [out = '.', wide = '960', ...looks] = args.filter((a) => !a.startsWith('--'));
const [width = 960, height = Math.round((width * 10) / 16)] = wide.split('x').map(Number);
type Door = { library: Library & { built?: Promise<Gallery> } };
mkdirSync(out, { recursive: true });

/** Slots that do not build at the moment. The others are shown all the same. */
const broken = new Set<string>();

/** The page's own start, with what is in the folders written into it while it is built. */
function start(): string {
	const loaders = (pattern: string) =>
		`{${[...new Glob(pattern).scanSync(ROOT)]
			.sort()
			.filter((path) => !broken.has(path))
			.map((path) => `'${path}': () => import('${ROOT}${path}')`)
			.join(',\n')}}`;
	const text = (name: string) =>
		existsSync(`${ROOT}bake/library/${name}`)
			? `() => fetch('/bake/library/${name}').then((r) => r.text())`
			: 'undefined';
	return `
		import { openLibrary } from '${ROOT}library/view/open.ts';
		import { sourceOf } from '${ROOT}library/view/source.ts';
		import { LOOKS } from '${ROOT}library/view/wall.ts';
		LOOKS.still = ${flag('looks') ?? 'LOOKS.still'};
		LOOKS.moving = Math.min(LOOKS.moving, LOOKS.still);
		const parts = {
			slots: ${loaders('plugs/slots/*.ts')},
			kept: ${loaders('plugs/kept/*/*.json')},
			baked: ${text('things.jsonl')},
			night: ${text('night.jsonl')},
			sheet: async () => '/bake/library/night.webp',
			print: 'film'
		};
		globalThis.library = openLibrary(document.querySelector('main'), {
			source: () => sourceOf(parts),
			city: '/munich'
		});`;
}
const plugin: BunPlugin = {
	name: 'munich:library',
	setup(build) {
		build.onResolve({ filter: /^munich:library$/ }, ({ path }) => ({ path, namespace: 'start' }));
		build.onLoad({ filter: /./, namespace: 'start' }, () => ({ contents: start(), loader: 'js' }));
	}
};

/** What the page has asked for since it was opened, in packed bytes. */
let sent = 0;
const weigh = async (file: Blob) => {
	const packed = /javascript|json|octet/.test(file.type);
	const bytes = packed ? Bun.gzipSync(await file.arrayBuffer()).length : file.size;
	sent += bytes;
};

async function build() {
	const built = await Bun.build({
		throw: false,
		entrypoints: ['munich:library'],
		plugins: [plugin],
		target: 'browser',
		splitting: true,
		minify: true,
		naming: { entry: 'start.js', chunk: '[hash].js' }
	});
	if (built.success) return built.outputs;
	const known = broken.size;
	for (const log of built.logs) {
		const slot = log.position?.file.match(/plugs\/slots\/[^/]+\.ts$/)?.[0];
		if (slot && !broken.has(slot)) console.warn(`left out, it does not build: ${log}`);
		if (slot) broken.add(slot);
	}
	if (broken.size === known) throw new AggregateError(built.logs, 'the library did not build');
	return build();
}

async function serve() {
	const scripts = new Map((await build()).map((o) => [o.path.replace(/^.*\//, ''), o]));
	const styles = ['library.css', 'view/opened.css'].map((f) =>
		Bun.file(`${ROOT}library/${f}`).text()
	);
	const css = (await Promise.all(styles)).join('\n').replace(/^@import .*$/m, '');
	const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0}${css}</style><main></main><script type="module" src="/start.js"></script></html>`;
	return Bun.serve({
		port: 0,
		// Four cores for everybody: a large file may take its time.
		idleTimeout: 120,
		async fetch(req) {
			const path = new URL(req.url).pathname;
			const script = scripts.get(path.slice(1));
			if (script) {
				await weigh(script);
				return new Response(script, { headers: { 'content-type': 'text/javascript' } });
			}
			if (/^\/(assets|bake\/library)\/([\w-]+\/)*[\w.-]+$/.test(path) && !path.includes('..')) {
				await weigh(Bun.file(ROOT + path.slice(1)));
				return new Response(Bun.file(ROOT + path.slice(1)));
			}
			if (path !== '/') return new Response('not here', { status: 404 });
			return new Response(page, { headers: { 'content-type': 'text/html' } });
		}
	});
}

/** Waits until every tile on the screen has its picture, or says that it has none. */
const pictured = (tab: Page) =>
	tab.waitForFunction(
		() => {
			const tiles = [...document.querySelectorAll('.library-wall li')].filter((li) => {
				const { top, bottom } = li.getBoundingClientRect();
				return bottom > 0 && top < innerHeight;
			});
			return tiles.length > 0 && tiles.every((li) => li.matches('.there, .missing'));
		},
		null,
		{ polling: 200 }
	);

/** What the last picture asked of the graphics card. */
const cost = (tab: Page) =>
	tab.evaluate(async () => {
		const gallery = await (globalThis as unknown as Door).library.built;
		const { calls, triangles } = gallery?.renderer.info.render ?? { calls: 0, triangles: 0 };
		return `${calls} calls, ${triangles.toLocaleString('en-US')} triangles`;
	});

async function look(tab: Page, url: string, item: string): Promise<string> {
	const cut = item.indexOf('=');
	const name = cut < 0 ? item : item.slice(0, cut);
	const [hash = '', over] = (cut < 0 ? '' : item.slice(cut + 1)).split('~');
	const began = performance.now();
	sent = 0;
	const since = () =>
		`${((performance.now() - began) / 1000).toFixed(1)} s, ${Math.round(sent / 1024)} KB`;
	const said: string[] = [];
	await tab.goto('about:blank');
	await tab.emulateMedia({ reducedMotion: over ? 'no-preference' : 'reduce' });
	await tab.goto(`${url}#${hash}`);
	await tab.waitForSelector('.library-wall li');
	said.push(`wall ${since()}`);
	if (/^[^?]/.test(hash)) {
		const id = decodeURIComponent(hash.split(/[@?]/)[0]!);
		const known = await tab.locator(`.library-wall a[data-id="${id}"]`).count();
		if (!known) throw new Error(`there is no thing called ${id}`);
		await tab.waitForSelector('.library-open.there');
		said.push(`opened ${since()}`);
		// With less motion asked for, the page draws only what changed and then rests.
		await tab.waitForFunction(() => (globalThis as unknown as Door).library.opened()?.settled);
		said.push(`settled ${since()}`);
	} else {
		await tab.waitForSelector('.library-wall :is(.there:not(.unseen), .missing)');
		said.push(`first ${since()}`);
		await pictured(tab);
		said.push(`all on screen ${since()}`);
		if (over) {
			await tab.locator('.library-wall li:not(.unseen) a', { hasText: over }).first().hover();
			await tab.waitForSelector('.library-wall .alive');
			await tab.waitForTimeout(1500);
		}
	}
	said.push(await cost(tab));
	const path = `${out}/${name}.jpg`;
	await tab.screenshot({ path, type: 'jpeg', quality: 92 });
	return `${path}: ${said.join('; ')}`;
}

const server = await serve();
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const context = await browser.newContext({
		viewport: { width, height },
		deviceScaleFactor: Number(flag('scale') || 1),
		colorScheme: flag('dark') === undefined ? 'light' : 'dark',
		hasTouch: flag('touch') !== undefined,
		isMobile: flag('touch') !== undefined
	});
	const tab = await context.newPage();
	tab.setDefaultTimeout(Number(flag('wait') ?? 90) * 1000);
	tab.on('console', (m) => {
		if (m.type() === 'error' || m.type() === 'warning')
			console.error('page:', m.text().slice(0, 600));
	});
	tab.on('pageerror', (e) => console.error('page:', e.stack ?? e.message));
	for (const item of looks) console.log(await look(tab, server.url.href, item));
} finally {
	await browser.close();
	server.stop(true);
}
