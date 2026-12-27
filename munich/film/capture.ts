// Takes stills or frames of a shot from the real engine in a headless browser.
//
//   bun munich/film/capture.ts <outDir> <width> <shot>@<second> [...]      stills
//   bun munich/film/capture.ts <outDir> <width> <shot>:<fps> [...]        every frame, for a clip
import { mkdirSync } from 'node:fs';
import { openStage } from './browser';
import { SERIES } from './series';

const [out = '.', wide = '1280', ...wanted] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const stage = await openStage(Number(wide));
const seconds = Object.fromEntries(SERIES.flatMap((e) => e.shots).map((s) => [s.id, s.lasts]));
const items = wanted.flatMap((item) => {
	const [shot = '', fps] = item.split(':');
	if (!fps) return [item];
	const count = Math.round((seconds[shot] ?? 0) * Number(fps));
	return Array.from({ length: count }, (_, i) => `${shot}@${(i / Number(fps)).toFixed(4)}`);
});
const film = items.length > wanted.length;
let frame = 0;
for (const item of items) {
	const [shot = '', at = '0'] = item.split('@');
	const start = performance.now();
	const stats = await stage.shot(shot, Number(at));
	const name = film ? `${out}/${String(frame++).padStart(5, '0')}.jpg` : `${out}/${shot}-${at}.jpg`;
	await stage.save(name);
	if (film && frame % 50) continue;
	console.log(`${name} ${JSON.stringify(stats)} ${Math.round(performance.now() - start)} ms`);
}
await stage.close();
