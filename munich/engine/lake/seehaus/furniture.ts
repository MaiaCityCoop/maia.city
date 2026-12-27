// The simplest table there is, two hundred and seventy times: four boards on a frame of green
// steel, two boards for each bench. Close by every board has its broken edges and its gaps; from
// across the lake the set is three boxes.
import { Group, Matrix4 } from 'three';
import { chance } from '../../people/random';
import type { Frame } from '../../part';
import { floorAt } from './floor';
import { type Item, Lot } from './lots';
import { Mould, type V3 } from './mould';
import { SETS, TABLE } from './plan';
import { dappled } from './dapple';
import { boards, painted } from './skins';

const { long, wide, high, bench, seat } = TABLE;
const THICK = 0.03;

/**
 * How a table is left when the garden is closed: one end up on a bench, so that rain and snow run
 * off it. Photographs of the garden in November show it table for table.
 */
const TILTED = new Matrix4()
	.makeTranslation(0, 0.235, 0.36)
	.multiply(new Matrix4().makeRotationZ(0.3));
const LEVEL = new Matrix4();

/** All the wood of a set: the top and two benches, each one slab of glued boards. */
export function setWood(fine: boolean, closed = false): Mould {
	const [m, top] = [new Mould(), new Mould()];
	const lay = (to: Mould, y: number, z: number, across: number) => {
		if (fine) to.slab([0, y - THICK / 2, z], long, THICK, across, 0.055);
		else to.box([0, y - THICK / 2, z], [long, THICK, across]);
	};
	lay(top, high, 0, wide);
	m.join(top, closed ? TILTED : LEVEL);
	for (const s of [-1, 1]) lay(m, seat, s * bench, 0.27);
	return m;
}

/** The steel under it: two trestles for the table, two for each bench, crossed braces between. */
export function setSteel(fine: boolean, closed = false): Mould {
	const m = new Mould();
	const bar = 0.026;
	const trestle = (to: Mould, x: number, z: number, w: number, top: number) => {
		for (const s of [-1, 1]) to.box([x, top / 2, z + (s * w) / 2], [bar * 1.3, top, bar * 0.7]);
		to.box([x, top - bar / 2, z], [bar * 1.4, bar, w + bar]);
		if (fine) to.box([x, 0.07, z], [bar * 0.7, bar, w]);
	};
	const table = new Mould();
	for (const x of [-0.8, 0.8]) {
		trestle(table, x, 0, 0.52, high - THICK);
		for (const s of [-1, 1]) trestle(m, x, s * bench, 0.2, seat - THICK);
		if (!fine) continue;
		const inward = x - Math.sign(x) * 0.36;
		for (const s of [-1, 1]) {
			const path: V3[] = [
				[x, 0.38, s * 0.25],
				[inward, high - THICK - 0.012, -s * 0.2]
			];
			table.tube(path, 0.008, 4);
		}
		table.box([inward, high - THICK - 0.012, 0], [0.02, 0.02, 0.46]);
	}
	return m.join(table, closed ? TILTED : LEVEL);
}

export class Furniture {
	readonly object = new Group();
	/** Always as they are, then those under the trees: set out, and left for the winter. */
	private readonly front: Lot[];
	private readonly open: Lot[];
	private readonly closed: Lot[];

	constructor() {
		const items = SETS.map((t) => ({
			...{ x: t.x, z: t.z, turn: t.turn, zone: t.zone },
			// Four feet on uneven gravel: the set stands on the mean of the ground under it.
			y: (floorAt(t.x - 0.7, t.z) + floorAt(t.x + 0.7, t.z)) / 2,
			tint: hue(t.seed, t.zone === 'front')
		}));
		const [wood, steel] = [dappled(boards()), painted(0x24463a, 0.45)];
		const lots = (list: Item[], shut: boolean) => [
			new Lot(
				list,
				[
					{ shape: setWood(true, shut).geometry(), until: 13 },
					{ shape: setWood(false, shut).geometry(), until: 400 }
				],
				wood
			),
			new Lot(
				list,
				[
					{ shape: setSteel(true, shut).geometry(), until: 11 },
					{ shape: setSteel(false, shut).geometry(), until: 70 }
				],
				steel
			)
		];
		const [front, shade] = [
			items.filter((i) => i.zone === 'front'),
			items.filter((i) => i.zone !== 'front')
		];
		this.front = lots(front, false);
		this.open = lots(shade, false);
		this.closed = lots(shade, true);
		for (const lot of [...this.front, ...this.open, ...this.closed]) this.object.add(...lot.meshes);
	}

	update(frame: Frame): void {
		const shut = frame.air.season === 'winter';
		for (const lot of this.front) lot.update(frame);
		for (const lot of this.open) lot.update(frame, shut ? -2 : 1);
		for (const lot of this.closed) lot.update(frame, shut ? 1 : -2);
	}

	dispose(): void {
		for (const lot of [...this.front, ...this.open, ...this.closed]) lot.dispose();
	}
}

/** By the water the tables were varnished last spring, red and glossy; under the trees long ago. */
function hue(seed: number, fresh: boolean): [number, number, number] {
	const [old, bright] = [chance(seed, 31), 0.86 + chance(seed, 32) * 0.28];
	if (fresh) return [bright * 0.98, bright * (0.66 + old * 0.1), bright * (0.5 + old * 0.12)];
	return [bright, bright * (0.94 + old * 0.1), bright * (0.86 + old * 0.24)];
}
