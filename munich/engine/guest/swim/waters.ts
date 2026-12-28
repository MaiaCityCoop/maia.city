// The city's water as a body meets it: where one can swim, what one runs into, where a rope keeps
// one from a weir, and where one gets out again.
import { WORLD } from '../../../city/geo';
import { piersOf } from '../../../bake/water/piers';
import { onDeck } from '../../riverside/decks';
import { toBank } from '../../lake/place';
import { inLake } from '../../lake/seam';
import { newTouch } from '../../move/solids';
import type { Space } from '../../move/space';
import { GIRTH, TALL } from '../../move/walk';
import type { Cells } from '../../water/cells';
import { type Water, still, waterAt } from '../../water/surface';
import { clearance, onPier } from '../kinds/water/shore';
import { Bed } from './bed';
import { type Ladder, laddersOf, LOW } from './ladders';
import { behindRope, type Rope, ropeOf, WEIRS } from './weirs';

/** Half the width of a swimming body, arms drawn in. */
export const WIDE = 0.32;
/** Water shallower than this carries nobody: one kneels on the gravel and gets up. */
export const STANDS = 0.6;
/** Metres inside of the world's own edge to which one can swim. */
const SHORT = 19;
/** Metres in front of it in which the river lets go of whoever it carries. */
const CALMS = 30;
/** Metres to the edge of the world. The lake lies across it and is whole. */
const toEdge = (x: number, z: number): number =>
	Math.min(x - WORLD.minX, WORLD.maxX - x, z - WORLD.minZ, WORLD.maxZ - z);
const outside = (x: number, z: number): boolean => toEdge(x, z) < SHORT;
/** The share of the current that takes a body along: nobody is pressed against the end of the map. */
export const carries = (x: number, z: number): number =>
	Math.min(Math.max((toEdge(x, z) - SHORT) / CALMS, 0), 1);
/** Metres from which one gets hold of a ladder in the water, and on top of its wall. */
const REACH = 2.1;
const HOLDS = 1.7;

/** A way out of the water: what it is, and where one then stands. */
export type Way = {
	kind: 'stand' | 'kerb' | 'ladder';
	x: number;
	y: number;
	z: number;
	/** The way one looks there. */
	yaw: number;
};

/** By the space they were looked for in: it goes with whoever moves there, the river stays. */
type Known = { sheet: Cells; ladders: readonly Ladder[]; since: number };
const found = new WeakMap<Space, Known>();
const here = still();
const beside = still();
const touch = newTouch();
const RING = Array.from({ length: 12 }, (_, i) => [
	Math.sin((i / 6) * Math.PI),
	-Math.cos((i / 6) * Math.PI)
]) as readonly (readonly [number, number])[];

export class Waters {
	readonly bed: Bed;
	readonly ropes: readonly Rope[];
	private hung: readonly Ladder[] | null = null;
	/** How often other water had come when they were looked for. */
	private since = 0;
	private readonly piers = piersOf();

	constructor(
		readonly space: Space,
		sheet: Cells | null
	) {
		this.bed = new Bed(space.height, sheet);
		const { bed } = this;
		// Gravel lies deeper than the city around it, and one stands there all the same.
		space.rooms.push({
			floor: () => null,
			free: () => null,
			dug: (x, z) => (bed.mine(x, z) ? bed.ground(x, z) : null)
		});
		this.ropes = WEIRS.flatMap((w) => ropeOf(w) ?? []);
	}

	/** Looked for when somebody first comes to the water, never at the start. */
	get ladders(): readonly Ladder[] {
		const { changes = 0 } = this.bed.sheet ?? {};
		if (changes !== this.since) this.hung = null;
		this.since = changes;
		this.hung ??= this.search();
		return this.hung;
	}

	/** The search goes along every bank of the city, so all who swim in one river share what it found. */
	private search(): readonly Ladder[] {
		const { sheet } = this.bed;
		if (!sheet) return [];
		const known = found.get(this.space);
		const { changes: since } = sheet;
		if (known?.sheet === sheet && known.since === since) return known.ladders;
		const ladders = laddersOf(this.bed, this.space, this.ropes);
		found.set(this.space, { sheet, ladders, since });
		return ladders;
	}

	/** Whether a place lies within `more` metres of a pier of a bridge. */
	private pier(x: number, z: number, more: number): boolean {
		for (const { at, along, half, long } of this.piers) {
			const [dx, dz] = [x - at[0], z - at[1]];
			if (Math.abs(dx) + Math.abs(dz) > 60) continue;
			const u = Math.abs(dx * along[0] + dz * along[1]);
			const v = Math.abs(dx * along[1] - dz * along[0]);
			if (v < half + more && u < long / 2 + more) return true;
		}
		return false;
	}

	/** Whether a pier or a house stands at a place of the water. */
	private stone(x: number, z: number, y: number): boolean {
		if (this.pier(x, z, 0.05)) return true;
		at.x = x;
		at.y = y;
		at.z = z;
		return this.space.nearest(at, 0.12, touch);
	}

	/** Whether no pier stands here, for the feet of somebody who wades. */
	stands(x: number, z: number): boolean {
		return !this.pier(x, z, 0.3);
	}

	/** Whether the middle of a body can be here. */
	open(x: number, z: number): boolean {
		const lake = inLake(x, z);
		if (lake ? onPier(x, z) : outside(x, z)) return false;
		const w = waterAt(x, z, 0, here);
		return !!w && w.depth > 0.1 && !this.stone(x, z, w.level + 0.2);
	}

	/** Whether a shoulder would touch something here: stone, planks, or a bank that stands up. */
	private hard(x: number, z: number, level: number): boolean {
		if (inLake(x, z)) return onPier(x, z) || (clearance(x, z) < -0.5 && toBank(x, z) > 0.5);
		if (outside(x, z)) return true;
		if (waterAt(x, z, 0, here)) return this.stone(x, z, here.level + 0.2);
		return this.bed.ground(x, z) > level + 0.35;
	}

	/** Whether a whole body fits here: its middle in the water, its shoulders beside nothing. */
	fits(x: number, z: number, level: number): boolean {
		if (!this.open(x, z)) return false;
		for (let i = 0; i < 12; i += 2) {
			const [dx, dz] = RING[i]!;
			if (this.hard(x + dx * WIDE, z + dz * WIDE, level)) return false;
		}
		return true;
	}

	/** The way out of whatever the body touches here; false where nothing is. */
	push(x: number, z: number, level: number, out: { x: number; z: number }): boolean {
		out.x = out.z = 0;
		for (const [dx, dz] of RING) {
			const [px, pz] = [x + dx * (WIDE + 0.12), z + dz * (WIDE + 0.12)];
			if (!this.hard(px, pz, level) && this.wet(px, pz)) continue;
			out.x -= dx;
			out.z -= dz;
		}
		const long = Math.hypot(out.x, out.z);
		if (long < 0.05) return false;
		out.x /= long;
		out.z /= long;
		return true;
	}

	private wet(x: number, z: number): boolean {
		return !!waterAt(x, z, 0, here);
	}

	/** How one leaves the water from here, or null: by getting up, over a kerb, up a ladder. */
	leaves(x: number, z: number, time: number): Way | null {
		const w = waterAt(x, z, time, beside);
		if (!w) return null;
		const { level, depth } = w;
		if (depth < STANDS) {
			const y = level - depth;
			if (!this.stone(x, z, y + 1)) return { kind: 'stand', x, y, z, yaw: Number.NaN };
		}
		return this.climbs(x, z, level);
	}

	/** The kerb or the ladder within reach of somebody in the water. */
	climbs(x: number, z: number, level: number): Way | null {
		for (const l of this.near(x, z)) {
			if (Math.hypot(l.x + l.outX * WIDE - x, l.z + l.outZ * WIDE - z) > REACH) continue;
			const [bx, bz] = [l.x - l.outX * l.back, l.z - l.outZ * l.back];
			return { kind: 'ladder', x: bx, y: l.top, z: bz, yaw: Math.atan2(-l.outX, l.outZ) };
		}
		for (let r = 0.5; r <= 1; r += 0.25)
			for (const [dx, dz] of RING) {
				const [px, pz] = [x + dx * r, z + dz * r];
				if (this.wet(px, pz)) continue;
				const way = this.kerb(px + dx * 0.45, pz + dz * 0.45, level);
				if (way) return { ...way, yaw: Math.atan2(dx, -dz) };
			}
		return null;
	}

	/** A place just behind the edge that one can roll on to and stand on. */
	private kerb(x: number, z: number, level: number): Way | null {
		if (this.wet(x, z)) return null;
		const y = inLake(x, z) && onPier(x, z) ? level + 0.5 : this.bed.floor(x, level + 1, z);
		if (y - level > LOW || y < level - 0.3) return null;
		if (onDeck(x, z) && y > level + LOW) return null;
		return this.space.free(x, y, z, GIRTH, TALL) ? { kind: 'kerb', x, y, z, yaw: 0 } : null;
	}

	private *near(x: number, z: number, more = REACH + 1): Iterable<Ladder> {
		for (const l of this.ladders) if (Math.abs(l.x - x) < more && Math.abs(l.z - z) < more) yield l;
	}

	/**
	 * The ladder whose top is within `reach` of somebody on the quay, the nearest one. Those
	 * behind a rope only lead out of the water.
	 */
	top(x: number, y: number, z: number, reach = HOLDS): Ladder | null {
		let best: Ladder | null = null;
		let far = reach;
		for (const l of this.near(x, z, reach + 2)) {
			const d = Math.hypot(l.x - l.outX * l.back - x, l.z - l.outZ * l.back - z);
			if (d >= far || Math.abs(l.top - y) > (reach > HOLDS ? 2.5 : 0.6)) continue;
			if (behindRope(this.ropes, l.x + l.outX, l.z + l.outZ)) continue;
			far = d;
			best = l;
		}
		return best;
	}
}

const at = { x: 0, y: 0, z: 0 };

export type { Water };
