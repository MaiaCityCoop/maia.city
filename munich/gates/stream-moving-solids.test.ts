// What stands in the way of a walker is known of the whole city, so that nothing has to follow them:
// it must be small, and nobody may get through a wall that kept them out before.
import { expect, test } from 'bun:test';
import type { Block } from '../engine/body';
import { newTouch, Solids, wallsOf } from '../engine/move/solids';
import { chance } from '../engine/people/random';

type Ring = [number, number][];
/** Houses of all shapes: with a yard, with a passage that cuts them in two, and joined to others. */
function houses(many: number): Block[] {
	const round = (n: number, i: number, x: number, z: number, r: number): Ring =>
		Array.from({ length: n }, (_, k) => {
			const [a, d] = [(k / n) * Math.PI * 2, r * (0.7 + 0.3 * chance(i * 31 + k, 1))];
			return [x + Math.cos(a) * d, z + Math.sin(a) * d];
		});
	return Array.from({ length: many }, (_, i): Block => {
		const [x, z] = [(i % 30) * 24 - 360, Math.floor(i / 30) * 24 - 360];
		const outer = round(5 + (i % 9), i, x, z, 11);
		const rings: Ring[] = [outer];
		if (i % 3 === 0) rings.push(round(4, i + many, x, z, 3));
		// Out to a wall in the middle and back on the same line.
		if (i % 5 === 0) outer.splice(1, 0, [x, z], outer[0]!);
		const block = { rings, low: 0, high: 12 } as Block;
		// Some come with their walls named one by one.
		return i % 7 ? block : { ...block, walls: rings.flatMap((ring) => wallsOf(ring)) };
	});
}

/** The way out of the walls by looking at each edge of all houses in turn. */
function plainly(blocks: readonly Block[], x: number, z: number, r: number): number {
	let deepest = 0;
	for (const { rings, walls } of blocks) {
		let [inside, best] = [false, Infinity];
		const edges = walls ?? rings.flatMap((ring) => wallsOf(ring as Ring));
		for (let k = 0; k < edges.length; k += 4) {
			const [ax, az, bx, bz] = edges.slice(k, k + 4).map(Math.fround) as [
				...[number, number],
				...[number, number]
			];
			const [ex, ez] = [bx - ax, bz - az];
			if (az > z !== bz > z && x < (ex * (z - az)) / ez + ax) inside = !inside;
			const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0), 1);
			best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
		}
		deepest = Math.max(deepest, r - (inside ? -best : best));
	}
	return deepest;
}

test('every wall stops whoever comes, and the walls of a city lie in little more than their corners', () => {
	const blocks = houses(600);
	const solids = new Solids(blocks);
	const edges = blocks.reduce(
		(n, { rings, walls }) =>
			n + (walls ?? rings.flatMap((ring) => wallsOf(ring as Ring))).length / 4,
		0
	);
	expect(solids.walls).toBeLessThan(edges * 11);
	const out = newTouch();
	let met = 0;
	for (let n = 0; n < 3000; n++) {
		const [x, z] = [chance(n, 5) * 740 - 370, chance(n, 6) * 500 - 370];
		const hit = solids.stands(x, z, 0.35, 1, 3, out);
		const deep = plainly(blocks, x, z, 0.35);
		expect([n, hit]).toEqual([n, deep > 0]);
		if (!hit) continue;
		met++;
		expect(out.depth).toBeCloseTo(deep, 4);
	}
	expect(met).toBeGreaterThan(500);
});
