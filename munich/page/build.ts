// Builds the stand-alone page into a folder: one script, one stylesheet, the baked map.
//
//   bun munich/page/build.ts <outDir>
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DATA } from '../versions';
import { NAMES } from './files';

const ROOT = new URL('../', import.meta.url).pathname;

export async function buildPage(out: string): Promise<void> {
	mkdirSync(`${out}/assets/materials`, { recursive: true });
	const built = await Bun.build({
		entrypoints: [`${ROOT}page/main.ts`],
		target: 'browser',
		minify: true
	});
	if (!built.success) throw new AggregateError(built.logs, 'the page did not build');
	// Parts that name their own file do so from their place in the source; here all lie in one folder.
	const script = (await built.outputs[0]!.text()).replaceAll('../../assets/', 'assets/');
	writeFileSync(`${out}/munich.js`, script);
	const css = ['ui/munich.css', 'film/subtitles.css'].map((f) => readFileSync(ROOT + f, 'utf8'));
	writeFileSync(`${out}/munich.css`, css.join('\n'));
	cpSync(`${ROOT}page/index.html`, `${out}/index.html`);
	for (const name of [...NAMES, 'materials/grown'])
		cpSync(`${ROOT}assets/${name}.bin`, `${out}/assets/${name}.bin`);
	for (const name of DATA)
		cpSync(`${ROOT}versions/data/${name}.bin`, `${out}/assets/kept/${name}.bin`);
}

if (import.meta.main) {
	const out = process.argv[2];
	if (!out) throw new Error('say where: bun munich/page/build.ts <outDir>');
	await buildPage(out);
	console.log(`the page is in ${out}`);
}
