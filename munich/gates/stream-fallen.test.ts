// What lies under the trees in autumn, and the blossom in spring: a phone works it out around the eye
// from its short list, the whole city for every tree at once. Both must lay the same leaves.
import { expect, setDefaultTimeout, test } from 'bun:test';
import { type InstancedBufferGeometry, type Mesh, PerspectiveCamera } from 'three';
import { CLEARS, readGreen } from '../bake/tiles/green/map';
import type { Season } from '../film/types';
import { growAll, standing } from '../engine/plants';
import { Cells } from '../engine/plants/cells';
import { type Fallen, Litter, LITTER_REACH, ROOM, WORDS } from '../engine/plants/litter';
import { Underfoot } from '../engine/stream/green/fallen';
import { Grove } from '../engine/stream/green/grove';
import { readTrees, type TreesFile } from '../engine/stream/green/trees';
import { yardTrees } from '../engine/yards/court/trees';
import { asset } from './read';

setDefaultTimeout(120_000);
const { baked, height } = readGreen();
const { models, first } = growAll();
const whole = standing(baked.props.arrays, height, first).concat(
	yardTrees(baked.buildings.arrays, height, first)
);
const grove = new Grove(
	readTrees(asset<TreesFile['meta']>('green/trees') as TreesFile),
	models,
	first
);
for (const name of Object.keys(CLEARS)) grove.replace(name, true);
const litter = new Litter(whole, models, new Cells(whole, 24), height);
const under = new Underfoot(grove, height);
const camera = new PerspectiveCamera();

/** The numbers of every tree whose leaves are drawn, by its place. */
function laid(of: Litter | Underfoot): Map<string, number[]> {
	const { list } = (of as unknown as { fallen: Fallen }).fallen;
	const [mesh] = of.group.children as [Mesh];
	const n = mesh.visible ? (mesh.geometry as InstancedBufferGeometry).instanceCount : 0;
	const rows = Array.from({ length: n }, (_, i) => [...list.slice(i * WORDS, (i + 1) * WORDS)]);
	return new Map(rows.map((row) => [`${row[0]!.toFixed(2)},${row[2]!.toFixed(2)}`, row]));
}
/** Goes there and looks; `above` metres over the ground. */
function look([x, z]: readonly [number, number], above = 1.7) {
	camera.position.set(x, height(x, z) + above, z);
	const frame = { camera, above } as never;
	litter.update(frame);
	under.update(frame);
	return [laid(litter), laid(under)] as const;
}
const PLACES = [
	[1149, -1388],
	[1214, -1388],
	[430, -640],
	[560, -1700],
	[0, 40]
] as const;
const season = (now: Season) => {
	litter.season(now);
	grove.season(now);
	under.season(now);
};

test('in autumn and in spring the same leaves lie under the same trees', () => {
	for (const now of ['autumn', 'spring'] as const) {
		season(now);
		let many = 0;
		// A few steps on nothing is looked up anew, and still nothing may be missing.
		for (const at of PLACES)
			for (const step of [0, 5]) {
				const spot = [at[0] + step, at[1]] as const;
				const [theirs, own] = look(spot);
				// Where there are more than there is room for, the farthest may be others.
				const sure = theirs.size < ROOM ? LITTER_REACH : 45;
				for (const [place, row] of theirs) {
					if (Math.hypot(row[0]! - spot[0], row[2]! - spot[1]) > sure) continue;
					const mine = own.get(place);
					expect([now, place, !!mine]).toEqual([now, place, true]);
					row.forEach((v, k) => expect(Math.abs(v - mine![k]!)).toBeLessThan(0.0065));
					many++;
				}
			}
		expect(many).toBeGreaterThan(now === 'autumn' ? 400 : 3);
	}
});

test('none in summer, and none from high above', () => {
	season('summer');
	expect(look(PLACES[0]).map(({ size }) => size)).toEqual([0, 0]);
	season('autumn');
	expect(look(PLACES[0], LITTER_REACH + 5).map(({ size }) => size)).toEqual([0, 0]);
	expect(look(PLACES[0])[1].size).toBeGreaterThan(20);
});
