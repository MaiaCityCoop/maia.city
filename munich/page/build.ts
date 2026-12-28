// Builds the stand-alone page into a folder: one script, one stylesheet, the typeface, the baked map.
//
//   bun munich/page/build.ts <outDir>
import type { BunPlugin } from 'bun';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

async function script(entry: string): Promise<string> {
	const built = await Bun.build({
		entrypoints: [`${ROOT}${entry}`],
		target: 'browser',
		minify: true,
		plugins: [lean]
	});
	if (!built.success) throw new AggregateError(built.logs, `${entry} did not build`);
	return built.outputs[0]!.text();
}
export const makerScript = () => script('engine/maker.ts');

/** The page's one script, as it is sent. */
export async function pageScript(): Promise<string> {
	// Parts that name their own file do so from their place in the source; here all lie in one folder.
	return (await script('page/main.ts'))
		.replaceAll(/(\.\.\/)+assets\//g, 'assets/')
		.replace(MAKER.source, MAKER.out);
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
	writeFileSync(`${out}/munich.js`, await pageScript());
	writeFileSync(`${out}/${MAKER.out}`, await makerScript());
	const sheets = ['ui/munich.css', 'ui/thumbs.css', 'film/subtitles.css'];
	const css = sheets.map((f) => readFileSync(ROOT + f, 'utf8'));
	writeFileSync(`${out}/munich.css`, css.join('\n'));
	cpSync(`${ROOT}page/index.html`, `${out}/index.html`);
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
