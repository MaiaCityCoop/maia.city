// Builds the stand-alone page into a folder: its scripts, one stylesheet, the typeface, the baked map.
//
//   bun munich/page/build.ts <outDir>
import type { BunPlugin } from 'bun';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { DATA } from '../versions';
import { buildModules } from '../modules/ship';
import { files, GREENS, GROUND, modules, NAMES, STATIONS, STONE, TILES, WATER } from './files';
import { leanShaders } from './lean';

const ROOT = new URL('../', import.meta.url).pathname;
/** The app's own typeface: the page asks no foreign host for it. */
const FONT = Bun.resolveSync(
	'@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2',
	ROOT
);

/** What the page opens with. The rest it fetches by itself, while somebody already looks round. */
const ENTRY = 'munich.js';
/** What a script needs before it can run at all. */
const NEEDED = /(?:import|from)\s*"\.\/([^"]+\.js)"/g;
/** What makes people beside the page, and where it lies (engine/aside.ts). */
const MAKER = { source: './maker.ts', out: 'assets/people-maker.js' };

/** Shaders travel without their comments. */
const lean: BunPlugin = {
	name: 'lean shaders',
	setup(build) {
		build.onLoad({ filter: /\/munich\/engine\/.*\.ts$/ }, ({ path }) => ({
			contents: leanShaders(readFileSync(path, 'utf8')),
			loader: 'ts'
		}));
	}
};

/** One script that needs no other: for a worker. */
async function script(entry: string): Promise<string> {
	const built = await Bun.build({
		entrypoints: [ROOT + entry],
		target: 'browser',
		minify: true,
		plugins: [lean]
	});
	if (!built.success) throw new AggregateError(built.logs, `${entry} did not build`);
	return built.outputs[0]!.text();
}
export const makerScript = () => script('engine/maker.ts');

export type Scripts = {
	/** Each as it is sent, by the name it lies under. */
	all: Record<string, string>;
	/** Those that have to be there before there is anything to see. */
	first: string[];
	/** Those the whole city needs besides (ui/views.ts); what is left is only fetched when asked for. */
	city: string[];
};

export async function pageScripts(): Promise<Scripts> {
	const built = await Bun.build({
		entrypoints: [`${ROOT}page/main.ts`],
		target: 'browser',
		minify: true,
		plugins: [lean],
		splitting: true,
		naming: { entry: ENTRY, chunk: 'munich-[name]-[hash].js' }
	});
	if (!built.success) throw new AggregateError(built.logs, 'the page did not build');
	const all: Record<string, string> = {};
	// Parts that name their own file do so from their place in the source; here all lie in one folder.
	for (const output of built.outputs)
		all[basename(output.path)] = (await output.text())
			.replaceAll(/(\.\.\/)+assets\//g, 'assets/')
			.replace(MAKER.source, MAKER.out);
	const needs = (...names: string[]): string[] => {
		const list = new Set(names);
		// A set goes on with whatever is added while it is being read.
		for (const name of list) for (const [, it] of all[name]!.matchAll(NEEDED)) list.add(it!);
		return [...list];
	};
	const first = needs(ENTRY);
	const views = Object.keys(all).find((name) => name.startsWith('munich-views-'))!;
	return { all, first, city: needs(views).filter((name) => !first.includes(name)) };
}

/** The page itself, which asks for all of the first scripts at once: found one in the other they
 * would come one after the other. */
function withScripts(html: string, first: readonly string[]): string {
	const ahead = first.filter((name) => name !== ENTRY);
	const links = ahead.map((name) => `<link rel="modulepreload" href="${name}">`);
	return html.replace('</head>', `${links.join('')}</head>`);
}

/** The script of the worker that builds the houses near the eye. */
export async function builderScript(): Promise<string> {
	const built = await Bun.build({
		entrypoints: [`${ROOT}engine/stream/worker.ts`],
		target: 'browser',
		minify: true
	});
	if (!built.success)
		throw new AggregateError(built.logs, 'the builder of the houses did not build');
	return built.outputs[0]!.text();
}

export async function buildPage(out: string): Promise<void> {
	const sets = Object.keys(STONE).map((set) => `tiles/stone/${set}`);
	for (const folder of ['materials', 'tiles/ground', 'tiles/water', 'green', 'street', ...sets])
		mkdirSync(`${out}/assets/${folder}`, { recursive: true });
	const { all, first } = await pageScripts();
	for (const [name, script] of Object.entries(all)) writeFileSync(`${out}/${name}`, script);
	writeFileSync(`${out}/${MAKER.out}`, await makerScript());
	const sheets = ['ui/munich.css', 'ui/thumbs.css', 'film/subtitles.css'];
	const css = sheets.map((f) => readFileSync(ROOT + f, 'utf8'));
	writeFileSync(`${out}/munich.css`, css.join('\n'));
	const html = readFileSync(`${ROOT}page/index.html`, 'utf8');
	writeFileSync(`${out}/index.html`, withScripts(html, first));
	cpSync(FONT, `${out}/figtree.woff2`);
	const light = STATIONS.map((floor) => `under-${floor}`);
	for (const name of [...NAMES, ...light, 'people', 'materials/grown', 'materials/grown-small'])
		cpSync(`${ROOT}assets/${name}.bin`, `${out}/assets/${name}.bin`);
	const rest = [...GROUND.map((id) => `ground/${id}`), ...WATER.map((id) => `water/${id}`)];
	const stone = Object.entries(STONE).flatMap(([set, ids]) =>
		ids.map((id) => `stone/${set}/${id}`)
	);
	const cut = [...TILES, ...rest, ...stone].map((id) => `tiles/${id}`);
	for (const id of [...cut, ...GREENS.map((id) => `green/${id}`), 'street/things'])
		cpSync(`${ROOT}assets/${id}.bin`, `${out}/assets/${id}.bin`);
	writeFileSync(`${out}/${files.tiles.worker}`, await builderScript());
	await buildModules(out, modules);
	for (const name of DATA)
		cpSync(`${ROOT}versions/data/${name}.bin`, `${out}/assets/kept/${name}.bin`);
}

if (import.meta.main) {
	const out = process.argv[2];
	if (!out) throw new Error('say where: bun munich/page/build.ts <outDir>');
	await buildPage(out);
	console.log(`the page is in ${out}`);
}
