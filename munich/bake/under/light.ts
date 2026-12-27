// Bakes the light of the stations with the light baker of the rooms. One file per floor.
//
//   bun munich/bake/under/light.ts [--full] <floor> [...]      e.g. marienplatz-4, or `all`
//   bun munich/bake/under/light.ts --sky <floor> [...]         only the sky over the stairs, seconds
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { within } from '../../city/outlines';
import { pack, unpack } from '../../city/pack';
import type { LightFile, LightMeta } from '../../engine/rooms/store';
import { readWays, type UnderMeta } from '../../engine/under/data';
import type { Floor } from '../../engine/under/plan';
import type { Turn } from '../../engine/under/stations/shape';
import { roomOf } from '../../engine/under/stations';
import { openingsOf } from '../../engine/under/stations/opening';
import { frameOf } from '../../engine/under/stations/plain';
import { type Care, FULL } from '../rooms/bake';
import { addSky, bakeFloor, type Report } from './baker';

const ASSETS = new URL('../../assets/', import.meta.url).pathname;
/** Lamps, and daylight through the ways to the street; the sun itself is left out. */
const QUICK: Care = { points: 48, patches: 32, windows: 8, bounces: 6, spots: 0 };
const CAREFUL: Care = { ...FULL, bounces: 8, spots: 0 };

const inflated = (bytes: Uint8Array) => new Uint8Array(gunzipSync(bytes)).buffer;

/**
 * Points of the grid at eye level where people can stand. The rooms' own mean counts the whole box
 * around a room, and around two tubes and their passages most of that is earth.
 */
function standing({ min, size, cell }: LightMeta, floor: Floor, turn: Turn): number[] {
	const [w, h, d] = size;
	const j = Math.min(Math.max(Math.floor((1.6 - min[1]) / cell), 0), h - 1);
	const out: number[] = [];
	for (let k = 0; k < d; k++)
		for (let i = 0; i < w; i++) {
			const [x, z] = turn.back([min[0] + (i + 0.5) * cell, min[2] + (k + 0.5) * cell]);
			if (floor.cells.some((c) => c.floor.some((a) => within(a.ring, x, z))))
				out.push(i + w * (j + h * k));
		}
	return out;
}

const args = process.argv.slice(2);
const ways = readWays(unpack<UnderMeta>(inflated(readFileSync(`${ASSETS}under.bin`))));
const names = args.includes('all')
	? ways.floors.filter((f) => f.folder).map((f) => f.name)
	: args.filter((a) => !a.startsWith('--'));
for (const name of names) {
	const floor = ways.floors.find((f) => f.name === name)!;
	const room = roomOf(name, ways);
	const built = frameOf(floor, ways);
	const site = { floor, wells: built.wells.up, turn: built.turn, openings: openingsOf(built) };
	const { turn } = built;
	if (args.includes('--sky')) {
		const file = unpack<LightMeta>(inflated(readFileSync(`${ASSETS}under-${name}.bin`)));
		const light = addSky(room, site, file as LightFile);
		writeFileSync(`${ASSETS}under-${name}.bin`, gzipSync(pack({ light }, file.meta), { level: 9 }));
		console.log(`under-${name}.bin has its sky, ${site.openings.length} openings`);
		continue;
	}
	const care = args.includes('--full') ? CAREFUL : QUICK;
	const { meta, sets, light, triangles, patches }: Report = bakeFloor(room, site, care);
	const list = standing(meta, floor, turn);
	sets.forEach(({ mean }, s) => {
		const much = (i: number) =>
			0.21 * mean[i * 3]! + 0.72 * mean[i * 3 + 1]! + 0.07 * mean[i * 3 + 2]!;
		meta.sets[s]!.key = list.reduce((n, i) => n + much(i), 0) / Math.max(list.length, 1);
	});
	const bytes = gzipSync(pack({ light }, meta), { level: 9 });
	writeFileSync(`${ASSETS}under-${name}.bin`, bytes);
	const key = (set: string) => meta.sets.find((s) => s.name === set)!.key.toPrecision(3);
	console.log(
		`under-${name}.bin ${(bytes.length / 1024).toFixed(0)} KB, ${meta.size.join(' x ')} points ` +
			`${meta.cell} m apart, ${room.lamps.length} lamps, ${triangles} triangles, ${patches} ` +
			`patches, ${meta.took} s, mean light: lamps ${key('candles')}, sky ${key('sky')}`
	);
}
