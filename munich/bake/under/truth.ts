// The mapped rails near the tunnels, kept beside the gates: they hold the baked tracks to the map
// also where the map itself is not at hand. `bun munich/bake/under/truth.ts` writes them anew.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpack } from '../../city/pack';
import { readWays } from '../../engine/under/data';
import { spot } from '../../engine/under/line';
import { mapped } from './graph';

const here = (path: string) => new URL(path, import.meta.url);
/** Metres beside a tunnel within which a rail is kept. */
const NEAR = 30;
/** Metres between the places asked along a tunnel, and how wide a cell of those places is. */
const [EVERY, CELL] = [10, 40];

const plain = gunzipSync(readFileSync(here('../../assets/under.bin')));
const ways = readWays(unpack(new Uint8Array(plain).buffer) as never);
const at = spot();
const [kept, close] = [{} as Record<string, number[][]>, NEAR + EVERY];
for (const [system, classes] of Object.entries({ u: ['subway'], s: ['standard_gauge'] })) {
	const cells = new Map<string, [number, number][]>();
	for (const { line } of ways.tracks.filter((t) => t.system === system))
		for (let s = 0; s < line.length; s += EVERY) {
			const { x, z } = line.read(s, at);
			const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
			cells.set(key, [...(cells.get(key) ?? []), [x, z]]);
		}
	const beside = (x: number, z: number) => {
		for (let i = -1; i <= 1; i++)
			for (let k = -1; k <= 1; k++)
				for (const [a, b] of cells.get(`${Math.floor(x / CELL) + i},${Math.floor(z / CELL) + k}`) ??
					[])
					if (Math.hypot(a - x, b - z) < close) return true;
		return false;
	};
	kept[system] = [];
	for (const line of mapped(classes)) {
		// Long straight pieces have no point beside the tunnel although they run along it.
		const touches = line.some(([x, z], i) => {
			const [a, b] = line[i + 1] ?? [x, z];
			const n = Math.ceil(Math.hypot(a - x, b - z) / EVERY) || 1;
			return Array.from({ length: n + 1 }, (_, k) => k / n).some((t) =>
				beside(x + (a - x) * t, z + (b - z) * t)
			);
		});
		if (touches) kept[system].push(line.flat().map((v) => Math.round(v * 10) / 10));
	}
}
writeFileSync(here('../../gates/rails.truth.json'), `${JSON.stringify(kept)}\n`);
