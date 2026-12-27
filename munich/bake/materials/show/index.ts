// Draws photographed materials beside the formulas they replace, one or more sheets at a time.
//
//   bun munich/bake/materials/show/index.ts <folder> <sheet>:<view>:<name,name… or all>[:key=value…]
//   views: ball close far floor roof; keys: columns=2 wide=960 wet=0 deep=1 turn=1 indoors=1
//   PACK=grown shows the surfaces grown by code instead of the photographs
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { NAMES, type MaterialName } from '../../../engine/materials/names';
import { FILE } from '../recipes';
import type { Door, View } from './stage';

const ROOT = new URL('../../../', import.meta.url).pathname;
const [folder, ...sheets] = process.argv.slice(2);
const pack = '/pack.bin';
const file = process.env.PACK === 'grown' ? `${ROOT}assets/materials/grown.bin` : FILE;
if (!folder || !sheets.length) throw new Error('say where the pictures go and what to draw');

function ask(sheet: string): [string, Parameters<Door['show']>[0]] {
	const [title, view, names, ...keys] = sheet.split(':');
	const key = (name: string, usual: number) =>
		Number(keys.find((k) => k.startsWith(`${name}=`))?.split('=')[1] ?? usual);
	const chosen = names!.split(',').filter((n): n is MaterialName => NAMES.includes(n as never));
	return [
		`${folder}/${title}.png`,
		{
			pack,
			names: names === 'all' ? [...NAMES] : chosen,
			view: view as View,
			use: { deep: key('deep', 0) > 0, turn: key('turn', 0) > 0, indoors: key('indoors', 0) > 0 },
			wet: key('wet', 0),
			columns: key('columns', 2),
			wide: key('wide', 960)
		}
	];
}

const built = await Bun.build({ entrypoints: [`${import.meta.dir}/stage.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the stage did not build');
const script = await built.outputs[0]!.text();
const server = Bun.serve({
	port: 0,
	fetch(req) {
		const path = new URL(req.url).pathname;
		if (path === '/stage.js')
			return new Response(script, { headers: { 'content-type': 'text/javascript' } });
		if (path === pack) return new Response(Bun.file(file));
		if (path !== '/') return new Response('not here', { status: 404 });
		const page = '<!doctype html><body><script type="module" src="/stage.js"></script>';
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	}
});
const installed = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
try {
	const tab = await browser.newPage();
	tab.on('console', (m) => /error|warn/.test(m.type()) && console.error('page:', m.text()));
	tab.on('pageerror', (e) => console.error('page:', e.message));
	await tab.goto(server.url.href);
	await tab.waitForFunction(() => 'materials' in globalThis);
	type Page = { materials: Door };
	console.log(await tab.evaluate(() => (globalThis as unknown as Page).materials.about()));
	for (const [path, what] of sheets.map(ask)) {
		const start = performance.now();
		const picture = await tab.evaluate(
			(a) => (globalThis as unknown as Page).materials.show(a),
			what
		);
		await Bun.write(path, Buffer.from(picture.split(',')[1]!, 'base64'));
		console.log(path, `${((performance.now() - start) / 1000).toFixed(1)} s`);
	}
} finally {
	await browser.close();
	server.stop(true);
}
