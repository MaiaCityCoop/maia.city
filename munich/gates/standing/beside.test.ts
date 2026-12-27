// The rule that sets trunks out: the map's place if it is free, else the nearest one that is.
import { expect, test } from 'bun:test';
import { aside, beside, type Edge, lay, Near, sweptPaving } from '../../bake/beside';
import type { SurfaceAt } from '../../bake/lies';
import { CORE, type Pt } from '../../city/geo';

/** A street along x, 6 m wide, a pavement north of it and a house from z 10 on. */
function town() {
	const lies: SurfaceAt = (_, z) => (Math.abs(z) < 3 ? 'asphalt' : 'pavement');
	const [roads, walls] = [new Near<Edge>(12), new Near<Edge>(12)];
	lay(roads, [-50, 0], [50, 0], 3);
	lay(walls, [-50, 10], [50, 10], 0);
	// At x 30 a turn sweeps over the pavement.
	const swept = new Near<Edge>(12);
	lay(swept, [30, 0], [30, 7], 0.95);
	return { lies, roads, walls, swept, open: ([, z]: Pt) => z < 10 };
}

test('a tree of the map stays where it is, one in a wall or on the road steps aside', () => {
	const stand = beside(town());
	expect(stand([5, 6])).toEqual([5, 6]);
	const [atWall, onRoad] = [stand([5, 9.9])!, stand([5, 2.4])!];
	expect(10 - atWall[1]).toBeGreaterThanOrEqual(0.5);
	expect(Math.hypot(atWall[0] - 5, atWall[1] - 9.9)).toBeLessThan(1);
	expect(onRoad[1]).toBeGreaterThan(3.35);
	expect(onRoad[1]).toBeLessThan(4.5);
});

test('a trunk just inside a wall comes out, one deep in a house is given up', () => {
	const stand = beside(town());
	expect(stand([5, 10.3])![1]).toBeLessThan(9.6);
	expect(stand([5, 25])).toBeNull();
});

test('nothing is set out where a turn sweeps over the pavement', () => {
	const [x, z] = beside(town())([30.2, 6])!;
	expect(Math.hypot(Math.abs(x - 30), Math.max(z - 7, 0))).toBeGreaterThanOrEqual(1.44);
	const put = aside(town(), ([x]) => x < 40);
	const bench = put([30, 5], 1.15, 1);
	expect(Math.hypot(Math.abs(bench[0] - 30), Math.max(bench[1] - 7, 0))).toBeGreaterThan(2.09);
	expect(put([5, 5], 1.15, 1)).toEqual([5, 5]);
	// Something stands there already.
	expect(put([40.1, 5], 0.3, 0.2)[0]).toBeLessThan(40);
	// No way in is shut: what the map has in one steps out of it.
	const shut = { ...town(), open: ([a, b]: Pt) => b < 10 && Math.abs(a) > 2 };
	expect(Math.abs(aside(shut, () => true)([0.5, 6], 0.3, 0.1)[0])).toBeGreaterThan(2);
});

test('the plan of the centre learns which paving is swept, and leaves out the carriageway', () => {
	const { swept, lies } = town();
	const runs = sweptPaving(swept, lies);
	expect(runs.length).toBeGreaterThan(0);
	for (let k = 0; k < runs.length; k += 3) {
		const x = [0, runs[k + 2]!].map((n) => CORE.minX + (runs[k]! + n) / 2);
		const z = CORE.minZ + (runs[k + 1]! + 0.5) / 2;
		expect(x[0]! > 28 && x[1]! < 32).toBe(true);
		expect(z).toBeGreaterThan(3);
		expect(z).toBeLessThan(8.5);
	}
});
