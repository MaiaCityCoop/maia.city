// A place that builds a house itself takes the plain one away as it comes, and gives it back as it
// goes: with any of the places there or not, the tiles show exactly the houses that the whole map
// shows without them.
import { expect, test } from 'bun:test';
import { cutHouses } from '../bake/tiles/cut';
import { readTown } from '../bake/tiles/town';
import { readOutlines } from '../city/outlines';
import { goneFrom } from '../engine/opening';
import { PARTS } from '../engine/parts';
import { LAKE, split } from '../engine/pocket';
import type { PartName } from '../engine/solid/register';
import { coming } from '../engine/stream/budget';
import { once } from './standing/town';

const town = once(readTown);
const tiles = once(() => [...cutHouses(town()).values()]);
/** What the tiles leave out in a city without these parts. */
const byTiles = (left: ReadonlySet<PartName>): number[] =>
	tiles()
		.filter(({ meta }) => meta.instead && !left.has(meta.instead as PartName))
		.flatMap(({ arrays, meta }) => [...arrays.ids!.subarray(0, meta.own)])
		.sort((a, b) => a - b);
const byMap = (left: ReadonlySet<PartName>): number[] => {
	// A map keeps one list of these for all who ask (landmarks/replaced.ts), so each city has its own.
	const gone = goneFrom(readOutlines(town().arrays), !left.has(LAKE.name), left);
	return town()
		.houses.filter(({ i }) => gone.has(i))
		.map(({ i }) => i)
		.sort((a, b) => a - b);
};

test('the tiles leave out what the whole map leaves out, wherever a phone opens', () => {
	const places = {
		...{ Marienplatz: [0, 40], lake: [1537, -2448], wave: [1000, -760] },
		...{ Oktoberfest: [-1917, 645], football: [-77, 2936], corner: [-2800, -2500] }
	};
	const comes = coming({ rung: 'pocket', tiles: {} });
	expect(comes.size).toBeGreaterThan(2);
	const many = new Set<number>();
	// As the page opens, and once all that comes by itself has come.
	for (const [name, [x, z]] of Object.entries(places))
		for (const rung of ['pocket', 'bare'] as const)
			for (const there of [false, true]) {
				const { left } = split(PARTS, { x: x!, z: z! }, rung, comes);
				if (there) for (const site of comes) left.delete(site);
				const gone = byTiles(left);
				expect([name, rung, there, gone]).toEqual([name, rung, there, byMap(left)]);
				many.add(gone.length);
			}
	// The places do differ, or this would say nothing.
	expect(many.size).toBeGreaterThan(3);
});

test('with all parts there the tiles leave out what the whole city does', () => {
	const none: ReadonlySet<PartName> = new Set();
	expect(byTiles(none)).toEqual(byMap(none));
	expect(byTiles(none).length).toBeGreaterThan(50);
});
