// Where a foot may come down beside a vehicle: on a floor within a step, where a body fits, not in
// the water, not where somebody drives in the next seconds, and on the pavement rather than on
// the road whenever there is a choice.
import type { Pose } from '../move/ride';
import { outward } from '../move/ride';
import type { Space } from '../move/space';
import { GIRTH, TALL } from '../move/walk';
import { outOf, type Way } from './offer';

/** What a place outside has to be asked. */
export type Outside = {
	space: Space;
	/** Whether there is water here instead of ground. */
	wet?(x: number, y: number, z: number): boolean;
	/** Whether a vehicle is here within the next `soon` seconds. */
	busy?(x: number, z: number, time: number, soon: number): boolean;
};

export type Foot = { x: number; y: number; z: number };

/** Metres from the sill to the middle of whoever stands before it. */
const CLEAR = 0.52;
const BODY = 0.2;
/** Metres one steps down at most, and up. */
const DROP = 1.15;
/** Metres from a sill at which one still counts as having got out of it. */
const FAR = 3.2;
const RISE = 0.75;
/** Seconds for which nobody may come where one steps out. */
const SOON = 2;

const spot = { x: 0, y: 0, z: 0 };

/** Metres out of a door and along it, nearest first. */
const STEPS = [0, 0.3, 0.6, 0.95, 1.4, 1.9, 2.5]
	.flatMap((out) =>
		[0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2].map((by) => [out, by] as const)
	)
	.sort((a, b) => a[0] + Math.abs(a[1]) * 0.8 - (b[0] + Math.abs(b[1]) * 0.8));

/** Whether somebody can stand at a place at all. */
export function stands(at: Foot, from: number, time: number, town: Outside): boolean {
	const { space } = town;
	const y = space.floor(at.x, from + RISE, at.z);
	if (y > from + RISE || y < from - DROP) return false;
	if (!space.free(at.x, y, at.z, GIRTH, TALL) || town.wet?.(at.x, y, at.z)) return false;
	if (town.busy?.(at.x, at.z, time, SOON)) return false;
	at.y = y;
	return true;
}

/** Metres one is set aside at most when what one sat in is gone. */
const ASIDE = 16;

/** The nearest pavement around a place in the street, for whoever stands there all at once. */
export function ashore(at: Foot, time: number, town: Outside, out: Foot): boolean {
	const { space } = town;
	for (let r = 0; r <= ASIDE; r += 0.8)
		for (let k = 0; k < (r ? 16 : 1); k++) {
			out.x = at.x + Math.sin((k / 8) * Math.PI) * r;
			out.z = at.z + Math.cos((k / 8) * Math.PI) * r;
			out.y = at.y;
			if (!space.driven(out.x, out.z) && stands(out, at.y, time, town)) return true;
		}
	return false;
}

/** Writes where one stands after stepping out of a door; false when there is no such place. */
export function landing(
	pose: Pose,
	door: Way,
	body: { length: number; width: number },
	time: number,
	town: Outside,
	out: Foot
): boolean {
	const { at } = door;
	const turn = outOf(door);
	const [ol, oa] = [Math.sin(turn), Math.cos(turn)];
	let found = false;
	for (const [by, along] of STEPS) {
		if (CLEAR + by > (door.reach ?? FAR)) continue;
		const [left, ahead] = [
			at[0] + ol * (CLEAR + by) - oa * along,
			at[2] + oa * (CLEAR + by) + ol * along
		];
		// Never a place inside the vehicle's own shell.
		if (Math.abs(left) < body.width / 2 + BODY && Math.abs(ahead) < body.length / 2 + BODY)
			continue;
		outward(pose, left, at[1], ahead, spot);
		if (!stands(spot, spot.y, time, town)) continue;
		const driven = town.space.driven(spot.x, spot.z);
		if (driven && (found || door.kerb)) continue;
		out.x = spot.x;
		out.y = spot.y;
		out.z = spot.z;
		if (!driven) return true;
		found = true;
	}
	return found;
}
