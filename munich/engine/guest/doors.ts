// Which door somebody stands before, and which one they can leave by.
import { lends } from '../move/lent';
import { inward, newPose } from '../move/ride';
import type { Cam } from '../move/wish';
import { open, type Passenger, roomOf } from './aboard';
import { type Foot, landing, type Outside } from './landing';
import { type Offer, type Offers, outOf } from './offer';

export type Found = {
	ride: Offer | null;
	body: number;
	door: number;
	far: number;
	before: boolean;
};
export const newFound = (): Found => ({ ride: null, body: 0, door: 0, far: 0, before: false });

/** Metres from which one makes for a door with the key; from further off one has to walk. */
const MAKES = 6;
/** Metres from which something is asked whether one can get in. */
const NEAR = 7;
const pose = newPose();
const inner = { x: 0, y: 0, z: 0 };
const list: Offer[] = [];
lends(() => (list.length = 0));

/** The nearest open door within `reach` of somebody in the street, written into `out`. */
export function doorAt(
	offers: readonly Offers[],
	time: number,
	at: Foot,
	reach: number,
	out: Found
): boolean {
	out.ride = null;
	out.far = reach;
	for (const offer of offers) {
		const n = offer.near(time, at.x, at.y, at.z, NEAR, list);
		for (let i = 0; i < n; i++) doorsOf(list[i]!, time, at, out);
	}
	return out.ride !== null;
}

function doorsOf(ride: Offer, time: number, at: Foot, out: Found): void {
	for (let b = 0; b < ride.cabins.length; b++) {
		const room = ride.cabins[b]!;
		if (!ride.pose(time, b, pose)) continue;
		if (Math.hypot(pose.x - at.x, pose.z - at.z) > room.length / 2 + out.far + 1) continue;
		inward(pose, at.x, at.y, at.z, inner);
		for (let k = 0; k < room.doors.length; k++) {
			const door = room.doors[k]!;
			const turn = outOf(door);
			const [dl, da] = [inner.x - door.at[0], inner.z - door.at[2]];
			const beside = dl * Math.sin(turn) + da * Math.cos(turn);
			const along = Math.abs(da * Math.sin(turn) - dl * Math.cos(turn));
			const far = Math.hypot(beside, Math.max(along - door.wide / 2, 0));
			// One step up or down, never from a bridge into a train below it.
			if (beside < -0.4 || far >= out.far || Math.abs(inner.y - door.at[1]) > 1.2) continue;
			if (!open(ride, b, k, time)) continue;
			out.ride = ride;
			out.body = b;
			out.door = k;
			out.far = far;
			out.before = along < door.wide / 2;
		}
	}
}

/** Whether a walk at `vx`, `vz` leads into the door that was found. */
export function heads(found: Found, time: number, at: Foot, vx: number, vz: number): boolean {
	const { ride, body, door, far, before } = found;
	if (!ride || !before || far > 0.75) return false;
	const turn = outOf(ride.cabins[body]!.doors[door]!);
	ride.pose(time, body, pose);
	const k = 1 / Math.max(Math.hypot(pose.fx, pose.fz), 1e-6);
	// The way in, seen in the city: against the way out of the door.
	const [s, c] = [Math.sin(turn) * k, Math.cos(turn) * k];
	const [ox, oz] = [pose.fz * s + pose.fx * c, -pose.fx * s + pose.fz * c];
	return at !== null && -(vx * ox + vz * oz) > 0.35;
}

/** The nearest door that is open now and leads to a place to stand, or -1. That place is in `out`. */
export function wayOut(p: Passenger, time: number, town: Outside, out: Foot): number {
	const room = roomOf(p);
	p.ride.pose(time, p.body, pose);
	let [best, far] = [-1, MAKES];
	for (let i = 0; i < room.doors.length; i++) {
		const door = room.doors[i]!;
		const d = Math.hypot(door.at[0] - p.left, door.at[2] - p.ahead);
		if (d >= far || !open(p.ride, p.body, i, time)) continue;
		if (!landing(pose, door, room, time, town, inner)) continue;
		[best, far] = [i, d];
		Object.assign(out, inner);
	}
	return best;
}

/** Whether somebody inside walks into a door. */
export function walksInto(p: Passenger, door: number): boolean {
	const { at, wide } = roomOf(p).doors[door]!;
	const turn = outOf(roomOf(p).doors[door]!);
	const [ol, oa] = [Math.sin(turn), Math.cos(turn)];
	const [dl, da] = [at[0] - p.left, at[2] - p.ahead];
	const along = Math.abs(da * ol - dl * oa);
	return along < wide / 2 && dl * ol + da * oa < 0.75 && p.goLeft * ol + p.goAhead * oa > 0.4;
}

/** Copies a camera without making a new one. */
export const same = (from: Cam, to: Cam): Cam => Object.assign(to, from);
