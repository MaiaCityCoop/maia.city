// The current beside the piers of a bridge, worked out for a straight canal with a wall of stone in it:
// the water runs along the stone on both sides and never through it.
import { expect, test } from 'bun:test';
import { type Places, placesOf } from '../bake/water/bed';
import { type Cells, cellAt, cellsOf, distance } from '../bake/water/cells';
import type { Run } from '../bake/water/courses';
import { type Flow, flowOf, type Pier } from '../bake/water/flow';
import type { Pt } from '../city/geo';

const LONG = 160;
const WIDE = 24;
/** A pier three metres from the right bank, as under the Thalkirchner Brücke. */
const PIER: Pier = { at: [20.5, 80], along: [0, 1], half: 0.8, long: 36 };

/** Height of the water: nearly level, and a metre lower behind a sill at the end. */
const levelAt = (far: number): number => -far * 0.001 - (far > 130 ? 1 : 0);

/** A canal from north to south, a metre and a half deep. */
function canal(piers: readonly Pier[]): { cells: Cells; flow: Flow } {
	const ring: Pt[] = [
		[0, 0],
		[WIDE, 0],
		[WIDE, LONG],
		[0, LONG]
	];
	const cells = cellsOf([ring]);
	const edge = distance(cells, [ring], 12);
	const run: Run = {
		...{ name: 'canal', far: [0, LONG], falls: [], depth: 1.5, carries: 36 },
		line: [
			[WIDE / 2, 0],
			[WIDE / 2, LONG]
		],
		level: Float32Array.from({ length: LONG + 1 }, (_, i) => levelAt(i))
	};
	const places: Places = placesOf(cells, edge, [run]);
	const level = Float32Array.from(places.at, levelAt);
	const bed = Float32Array.from(edge, (e) => (e > 0 ? -1.5 : 0.5));
	const lake = new Uint8Array(cells.count);
	return { cells, flow: flowOf({ cells, edge, bed, level, lake, runs: [run], places, piers }) };
}

const narrow = canal([PIER]);

test('beside a pier the water runs along the stone, not through it', () => {
	const { cells, flow } = narrow;
	for (let z = 66; z < 94; z += 2)
		for (const x of [18.5, 22.5]) {
			const i = cellAt(cells, [x, z]);
			expect(Math.abs(flow.x[i]!)).toBeLessThan(0.15);
		}
});

test('a pier takes no speed from the water beside it', () => {
	const free = canal([]);
	const at = (c: typeof free) => c.flow.z[cellAt(c.cells, [9, 80])]!;
	expect(at(free)).toBeGreaterThan(0.7);
	expect(at(narrow)).toBeGreaterThan(at(free) * 0.95);
});
