// Vehicles that stand somewhere until somebody takes them: cars at the kerb, bicycles at a rack.
// Whoever draws them hands over their places and is told when a driver has moved one.
import { poseOf, type Wheels } from './drive';
import { type MakeName, MAKES } from './makes';
import { newPose, type Pose } from './ride';
import type { Space } from './space';

/** Where a vehicle stands, and what it is. */
export type Stand = Pose & { kind: MakeName };

export type Yard = {
	/** Puts the boxes of what is near a place into `space`, but not number `but`. */
	crowd(space: Space, x: number, z: number, r: number, but: number): void;
	/** The vehicle whose side is nearest to somebody in the street, or -1. */
	parked(x: number, z: number, reach: number): number;
	place(i: number): Stand;
	/** Draws one where its driver has brought it. `propped` is how far it rests on its stand. */
	put(i: number, w: Wheels, lit: boolean, propped?: number): void;
};

/** How far two wheels tip to the left on their stand, in radians. */
export const propOf = (kind: MakeName): number =>
	MAKES[kind].wheels === 4 ? 0 : kind === 'motorcycle' ? 0.17 : 0.09;

/** Adds the box of a body to what one cannot walk through. */
export function boxIn(
	space: Space,
	body: Pose,
	size: { length: number; width: number; height: number }
): void {
	const b = (space.boxes[space.crowded++] ??= {
		...{ x: 0, y: 0, z: 0, fx: 0, fz: 1 },
		...{ half: 0, wide: 0, tall: 0 }
	});
	const k = 1 / Math.max(Math.hypot(body.fx, body.fz), 1e-6);
	b.x = body.x;
	b.y = body.y;
	b.z = body.z;
	b.fx = body.fx * k;
	b.fz = body.fz * k;
	b.half = size.length / 2;
	b.wide = size.width / 2;
	b.tall = size.height;
	b.drives = false;
}

/** The low beam is 1 and the brake light 2, as in traffic/look/material.ts. */
export const lampsOf = (w: Wheels, lit: boolean): number =>
	(lit ? 1 : 0) | (w.foot < -0.05 ? 2 : 0);

const drawn = newPose();

export function yardOf(
	places: readonly Stand[],
	draw: (i: number, w: Wheels, lit: boolean) => void
): Yard {
	return {
		crowd(space, x, z, r, but) {
			for (let i = 0; i < places.length; i++) {
				const p = places[i]!;
				if (i === but || Math.abs(p.x - x) > r || Math.abs(p.z - z) > r) continue;
				boxIn(space, p, MAKES[p.kind]);
			}
		},
		parked(x, z, reach) {
			let [best, far] = [-1, reach];
			for (let i = 0; i < places.length; i++) {
				const p = places[i]!;
				if (Math.abs(p.x - x) > 9 || Math.abs(p.z - z) > 9) continue;
				const m = MAKES[p.kind];
				const [dx, dz] = [x - p.x, z - p.z];
				const along = Math.abs(dx * p.fx + dz * p.fz) - m.length / 2;
				const aside = Math.abs(dx * p.fz - dz * p.fx) - m.width / 2;
				const d = Math.hypot(Math.max(along, 0), Math.max(aside, 0));
				if (d < far) [best, far] = [i, d];
			}
			return best;
		},
		place: (i) => places[i]!,
		put(i, w, lit, propped = 0) {
			const p = places[i]!;
			poseOf(w, drawn);
			p.x = drawn.x;
			p.y = drawn.y;
			p.z = drawn.z;
			p.fx = drawn.fx;
			p.fy = drawn.fy;
			p.fz = drawn.fz;
			p.lean = drawn.lean! + propOf(w.make) * propped;
			draw(i, w, lit);
		}
	};
}
