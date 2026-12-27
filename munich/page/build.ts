// Builds the stand-alone page into a folder: one script, one stylesheet, the typeface, the baked map.
//
//   bun munich/page/build.ts <outDir>
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DATA } from '../versions';
import { buildModules } from '../modules/ship';
import { modules, NAMES, STATIONS } from './files';

const ROOT = new URL('../', import.meta.url).pathname;
/** The app's own typeface: the page asks no foreign host for it. */
const FONT = Bun.resolveSync(
	'@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2',
	ROOT
);

/** The page's one script, as it is sent. */
export async function pageScript(): Promise<string> {
	const built = await Bun.build({
		entrypoints: [`${ROOT}page/main.ts`],
		target: 'browser',
		minify: true
	});
	if (!built.success) throw new AggregateError(built.logs, 'the page did not build');
	// Parts that name their own file do so from their place in the source; here all lie in one folder.
	return (await built.outputs[0]!.text()).replaceAll(/(\.\.\/)+assets\//g, 'assets/');
}

export async function buildPage(out: string): Promise<void> {
	mkdirSync(`${out}/assets/materials`, { recursive: true });
	writeFileSync(`${out}/munich.js`, await pageScript());
	const sheets = ['ui/munich.css', 'ui/thumbs.css', 'film/subtitles.css'];
	const css = sheets.map((f) => readFileSync(ROOT + f, 'utf8'));
	writeFileSync(`${out}/munich.css`, css.join('\n'));
	cpSync(`${ROOT}page/index.html`, `${out}/index.html`);
	cpSync(FONT, `${out}/figtree.woff2`);
	const light = STATIONS.map((floor) => `under-${floor}`);
	for (const name of [...NAMES, ...light, 'people', 'materials/grown', 'materials/grown-small'])
		cpSync(`${ROOT}assets/${name}.bin`, `${out}/assets/${name}.bin`);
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
