// What guests bring along and put down: prams at the heads of the tables, rucksacks and bags on
// the gravel under the benches. The models are the ones the city's people carry.
import { BufferGeometry, Color, Float32BufferAttribute, Group } from 'three';
import * as carry from '../../people/models/carry';
import { PAINT } from '../../people/models/body';
import type { Shape } from '../../people/models/shape';
import { chance } from '../../people/random';
import type { Frame } from '../../part';
import { toBank } from '../place';
import { floorAt } from './floor';
import { type Item, Lot } from './lots';
import { place, room, SEATS, SETS, TABLES } from './plan';
import { painted } from './skins';

const FIXED: Record<number, number> = { [PAINT.black]: 0x17181a, [PAINT.steel]: 0x8f9396 };

/** A carried thing set down: `drop` metres lower, `back` metres nearer to its own middle. */
function still(shape: Shape, drop: number, back: number): BufferGeometry {
	const { corners } = shape;
	const g = new BufferGeometry();
	const list = (three: (c: (typeof corners)[number]) => readonly number[]) =>
		new Float32BufferAttribute(corners.flatMap(three), 3);
	g.setAttribute(
		'position',
		list(({ p }) => [p[0], p[1] - drop, p[2] - back])
	);
	g.setAttribute(
		'normal',
		list(({ n }) => n)
	);
	const hue = new Color();
	g.setAttribute(
		'color',
		list(({ paint, shade }) => {
			hue.set(FIXED[paint] ?? 0xffffff).multiplyScalar(shade);
			return [hue.r, hue.g, hue.b];
		})
	);
	return g;
}

const CLOTH = [0x1c1f26, 0x26324a, 0x3b3f3a, 0x5b2630, 0x6b5a42, 0x23423a, 0x7d8489, 0x8a4a2c];
const hueOf = (seed: number): readonly [number, number, number] => {
	const c = new Color(CLOTH[Math.floor(chance(seed, 1) * CLOTH.length)]!);
	return [c.r, c.g, c.b];
};

/** Parents park at the head of the table that is not at the water. */
function prams(): Item[] {
	const out: Item[] = [];
	SETS.forEach((t, i) => {
		if (chance(t.seed, 31) > 0.075) return;
		const far = 1.1 + 0.62;
		const [a, b] = [place(t, far, 0), place(t, -far, 0)];
		const [x, z] = toBank(...a) > toBank(...b) ? a : b;
		const free = TABLES.every((o, n) => n === i || Math.hypot(o.x - x, o.z - z) > 1.75);
		if (!free || room(x, z) < 0.3) return;
		const turn = t.turn + 1.57 * (chance(t.seed, 32) < 0.5 ? 1 : -1) + chance(t.seed, 33) * 0.6;
		const rank = Math.min(t.rank + 0.06, 0.98);
		out.push({ x, y: floorAt(x, z), z, turn, rank, tint: hueOf(t.seed) });
	});
	return out;
}

/** One guest in seven has a rucksack, on the ground behind the bench or under it. */
function bags(): Item[] {
	const out: Item[] = [];
	for (const seat of SEATS) {
		if (chance(seat.seed, 41) > 0.15 || seat.child) continue;
		const t = TABLES[seat.table]!;
		const side = Math.sign(seat.at[1]);
		const [x, z] = place(t, seat.at[0] + 0.24, side * (0.68 + chance(seat.seed, 42) * 0.16));
		out.push({
			...{ x, y: floorAt(x, z) - 0.02, z, rank: seat.rank, tint: hueOf(seat.seed) },
			turn: chance(seat.seed, 43) * 6.28,
			lean: 0.16 + chance(seat.seed, 44) * 0.2,
			size: 0.86 + chance(seat.seed, 45) * 0.2
		});
	}
	return out;
}

export class Belongings {
	readonly object = new Group();
	private readonly lots: Lot[];

	constructor() {
		const skin = painted(0xffffff, 0.85);
		const two = (make: (fine: boolean) => Shape, drop: number, back: number, near: number) => [
			{ shape: still(make(true), drop, back), until: near },
			{ shape: still(make(false), drop, back), until: near * 6 }
		];
		this.lots = [
			new Lot(prams(), two(carry.pram, 0, -0.8, 14), skin),
			new Lot(bags(), two(carry.backpack, 0.98, 0.18, 7), skin)
		];
		for (const { meshes } of this.lots) this.object.add(...meshes);
	}

	update(frame: Frame, share: number): void {
		for (const lot of this.lots) lot.update(frame, share);
	}

	dispose(): void {
		for (const lot of this.lots) lot.dispose();
	}
}
