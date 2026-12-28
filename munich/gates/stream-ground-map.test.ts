// Whoever builds on the map's own ground gets it out of the tiles around him, and finds the same: the
// floor of the Isar walk, the paving of a yard, the triangles of every lawn.
import { expect, test } from 'bun:test';
import { STEPS, WORDS } from '../bake/tiles/ground/cells';
import type { Arrays } from '../city/pack';
import { boxOf, tilesIn } from '../city/tile';
import { Floor } from '../engine/isar/floor';
import { forget } from '../engine/opening';
import type { Kit } from '../engine/parts';
import { asMap } from '../engine/stream/ground/again';
import { QUARTER, WHOLE } from '../engine/stream/ground/data';
import { files, tile, whole } from './stream-ground/map';

const map = () => whole().baked.ground.arrays;
const ids = () => [...files().keys()].filter((id) => /^\d/.test(id));
const built = (some: readonly string[]) =>
	asMap(some.map((id) => ({ tile: tile(id), fine: id.length === QUARTER })));

/** A piece by all it says; its triangles turned so that each begins with its lowest corner. */
function piecesOf({ pieces, kinds, xz, index, lift, turn }: Arrays): string[] {
	const out: string[] = [];
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const [surface, zone, x, z, size, first, , start, many] = pieces!.subarray(p, p + WORDS);
		const corner = (i: number) => {
			const v = first! + index![i]!;
			return `${xz![v * 2]} ${xz![v * 2 + 1]} ${lift![v]}`;
		};
		const triangles = Array.from({ length: many! / 3 }, (_, k) => {
			const i = start! + k * 3;
			return `${[corner(i), corner(i + 1), corner(i + 2)].sort().join('/')}:${turn![i / 3]}`;
		});
		out.push(
			[surface, zone, x, z, size, kinds![p / WORDS], Bun.hash(triangles.sort().join())].join()
		);
	}
	return out.sort();
}

test('all tiles together are the map, piece by piece', () => {
	const again = built(ids());
	expect(piecesOf(again)).toEqual(piecesOf(map()));
	const faces = ({ stepCells, stepXZ, stepLift }: Arrays) =>
		Array.from({ length: stepCells!.length / STEPS }, (_, c) => {
			const [x, z, size, first, many] = stepCells!.subarray(c * STEPS, (c + 1) * STEPS);
			const own = [stepXZ!, stepLift!].map((list) =>
				list.slice(first! * 4, (first! + many!) * 4).join()
			);
			return [x, z, size, ...own].join();
		}).sort();
	expect(faces(again)).toEqual(faces(map()));
}, 120_000);

test('the floor of the Isar walk is the same out of the tiles beside the river', () => {
	const { height } = whole();
	const near = { minX: -1300, minZ: 560, maxX: 960, maxZ: 3328 };
	const some = [...tilesIn(near, WHOLE), ...tilesIn(near, QUARTER)].filter((id) => files().has(id));
	const [own, all] = [new Floor(built(some), height), new Floor(map(), height)];
	let [seen, off] = [0, 0];
	for (let z = 700; z < 3300; z += 11.3)
		for (let x = -1250; x < 900; x += 7.7) {
			const [a, b] = [own.kind(x, z), all.kind(x, z)];
			if (b) seen++;
			if (a !== b || Math.abs(own.at(x, z) - all.at(x, z)) > 1e-9) off++;
		}
	expect([seen > 5000, off]).toEqual([true, 0]);
	expect(boxOf(some[0]!).minX).toBeLessThan(960);
}, 120_000);

test('a city whose ground comes and goes does not keep the whole one for the Isar walk', () => {
	const left = new Set(['viaduct at Candidplatz', 'gateways and yards']);
	const kept = (tiled: boolean) => {
		const ground = { arrays: { xz: new Uint16Array(4), field: new Uint8Array(3) } as Arrays };
		const baked = { ground, buildings: { arrays: {} } };
		forget({ baked, left } as unknown as Kit, tiled);
		return Object.keys(ground.arrays);
	};
	expect(kept(false)).toEqual(['xz']);
	expect(kept(true)).toEqual([]);
});
