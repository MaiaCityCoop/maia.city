// What of a game nobody walks through while it moves: its people, and the things it says so of.
// They are boxes among those of the vehicles, for as long as they stand where they are.
import { type Matrix4, Vector3 } from 'three';
import type { Space } from '../../engine/move/space';
import { boxIn } from '../../engine/move/yard';
import type { Folk } from '../draw/folk';
import type { Things } from '../draw/things';

const at = new Vector3();
/** A round thing as a square box of the same size. */
const SQUARE = 0.89;

export class Firm {
	private readonly all = new Map<
		number,
		{ person: boolean; id: number; r: number; tall: number }
	>();

	/** 0 thing or 1 person, its number, its radius, its height; radius 0 lets everybody through. */
	set([who, id, r, tall]: Float64Array): void {
		const key = id! * 2 + who!;
		if (r) this.all.set(key, { person: who === 1, id: id!, r: r!, tall: tall! });
		else this.all.delete(key);
	}

	get size(): number {
		return this.all.size;
	}
	/** It is no longer there, so nobody walks into it. */
	gone(who: 0 | 1, id: number): void {
		this.all.delete(id * 2 + who);
	}

	/** Puts what stands within `reach` of a place of the city into what one cannot walk through. */
	crowd(space: Space, x: number, z: number, reach: number, where: Matrix4, all: Pieces): void {
		const e = where.elements;
		for (const { person, id, r, tall } of this.all.values()) {
			const spot = person ? all.folk?.at(id) : all.things?.at(id);
			if (!spot) continue;
			at.set(spot.x, spot.y, spot.z).applyMatrix4(where);
			if (Math.hypot(at.x - x, at.z - z) > reach + r) continue;
			const size = { length: r * 2 * SQUARE, width: r * 2 * SQUARE, height: tall };
			boxIn(space, { x: at.x, y: at.y, z: at.z, fx: e[0]!, fz: e[2]! } as never, size);
		}
	}
}
type Pieces = { things?: Things; folk?: Folk };
