// Builds the stand-alone page into a folder: one script, one stylesheet, the baked map.
//
//   bun munich/page/build.ts <outDir>
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DATA } from '../versions';

const ROOT = new URL('../', import.meta.url).pathname;
const out = process.argv[2];
if (!out) throw new Error('say where: bun munich/page/build.ts <outDir>');
mkdirSync(`${out}/assets`, { recursive: true });
const built = await Bun.build({ entrypoints: [`${ROOT}page/main.ts`], target: 'browser' });
if (!built.success) throw new AggregateError(built.logs, 'the page did not build');
await Bun.write(`${out}/munich.js`, built.outputs[0]!);
const css = ['ui/munich.css', 'film/subtitles.css'].map((f) => readFileSync(ROOT + f, 'utf8'));
writeFileSync(`${out}/munich.css`, css.join('\n'));
cpSync(`${ROOT}page/index.html`, `${out}/index.html`);
for (const name of ['terrain', 'ground', 'buildings', 'props', 'streets'])
	cpSync(`${ROOT}assets/${name}.bin`, `${out}/assets/${name}.bin`);
for (const name of DATA)
	cpSync(`${ROOT}versions/data/${name}.bin`, `${out}/assets/kept/${name}.bin`);
console.log(`the page is in ${out}`);
