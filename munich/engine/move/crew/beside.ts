// Which trams and buses are so close that one sees who sits in them: at most two, each in a slot of
// its own for as long as it stays, and how clear the panes of each of its bodies are.
import { clear, glassOf } from '../../traffic/look/beside';
import { peopled } from '../fellows';
import { lends } from '../lent';
import { inward, newPose, type Ride, type Rides } from '../ride';

/** Metres to the side of a body from which its panes begin to clear, and where they are clear. */
export const [BEGINS, CLEAR] = [13, 10];
export const SLOTS = 2;
/** A vehicle that is a little nearer does not take the place of another at once. */
const KEEPS = 1.5;

export type Slot = { ride: Ride | null; far: number; shares: number[] };
export const newSlots = (): Slot[] =>
	Array.from({ length: SLOTS }, () => ({ ride: null, far: Infinity, shares: [] }));

type Eye = { x: number; y: number; z: number };
const found: Ride[] = [];
const pose = newPose();
const at = { x: 0, y: 0, z: 0 };

/** Metres from an eye to the shell of a body, or infinitely many when it is out of sight. */
export function farOf(ride: Ride, body: number, now: number, eye: Eye): number {
	const cabin = ride.cabins[body]!;
	if (!ride.pose(now, body, pose)) return Infinity;
	inward(pose, eye.x, eye.y, eye.z, at);
	return Math.hypot(
		Math.max(Math.abs(at.x) - cabin.width / 2, 0),
		Math.max(at.y - cabin.height, 0),
		Math.max(Math.abs(at.z) - cabin.length / 2, 0)
	);
}

/** How clear the panes of a body are at this distance. */
export function clearAt(far: number): number {
	const t = Math.min(Math.max((BEGINS - far) / (BEGINS - CLEAR), 0), 1);
	return t * t * (3 - 2 * t);
}

const near: Slot[] = [];
lends(() => (near.length = found.length = 0));
/** Gives the slots to the nearest two; `slots` is null for whoever rides, who has their own. */
export function lookAround(
	slots: Slot[],
	rides: readonly Rides[] | undefined,
	now: number,
	eye: Eye
): void {
	near.length = 0;
	for (const list of rides ?? []) {
		const n = list.near(now, eye.x, eye.y, eye.z, BEGINS, found);
		for (let i = 0; i < n; i++) {
			const ride = found[i]!;
			if (!peopled(ride.kind)) continue;
			const shares: number[] = [];
			let least = Infinity;
			for (let k = 0; k < ride.cabins.length; k++) {
				const far = farOf(ride, k, now, eye);
				shares.push(clearAt(far));
				least = Math.min(least, far);
			}
			if (least >= BEGINS) continue;
			const own = slots.some((s) => s.ride?.id === ride.id);
			near.push({ ride, far: least - (own ? KEEPS : 0), shares });
		}
	}
	near.sort((a, b) => a.far - b.far).length = Math.min(near.length, SLOTS);
	for (const slot of slots) {
		const same = near.findIndex((n) => n.ride!.id === slot.ride?.id);
		if (same < 0) slot.ride = null;
		else Object.assign(slot, near.splice(same, 1)[0]);
	}
	for (const slot of slots) if (!slot.ride && near.length) Object.assign(slot, near.shift());
}

/** Whoever rides has only their own vehicle, and all of it they can see into is clear. */
export function ownGlass(slots: Slot[], ride: Ride | null, sees: (body: number) => boolean): void {
	for (const slot of slots) slot.ride = null;
	if (!ride) return;
	const shares = ride.cabins.map((_, k) => (sees(k) ? 1 : 0));
	Object.assign(slots[0]!, { ride, far: 0, shares });
}

/** Leaves word for the traffic how clear the panes are. */
export function tellGlass(slots: readonly Slot[]): void {
	clear.clear();
	for (const { ride, shares } of slots) {
		if (!ride) continue;
		const number = Number(ride.id.slice(ride.id.indexOf('-') + 1));
		for (const [k, share] of shares.entries())
			if (share > 0) clear.set(glassOf(ride.kind === 'bus', number, k), share);
	}
}
