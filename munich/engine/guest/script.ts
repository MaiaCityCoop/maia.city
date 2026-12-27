// What a car that gives somebody a lift does, written down as a list of acts. Where it is at any
// second follows from the list and that second alone, so a film can play a lift again, forwards,
// backwards or from the middle.
import { newPose, type Pose } from '../move/ride';
import { reach } from '../traffic/sim/pose';
import type { World } from '../traffic/sim/world';
import { driven, speed, type Table } from './pace';
import { bodyAt, type Route, type Shift, type Wheelbase } from './route';

type Span = { from: number; to: number; route: Route };
/** In the place of vehicle `who`, which nobody sees in the meantime. */
export type Slot = Span & { does: 'slot'; who: number };
/** On its own, on a way that touches nobody's. */
export type Drive = Span & { does: 'drive'; table: Table; shift: Shift | null };
/** At the kerb, with its front at `u`. */
export type Stand = Span & { does: 'stand'; u: number; shift: Shift | null };
export type Act = Slot | Drive | Stand;

/** The act of a second, or null before the first and after the last. */
export function actAt(acts: readonly Act[], time: number): Act | null {
	for (let i = acts.length - 1; i >= 0; i--)
		if (time >= acts[i]!.from) return time < acts[i]!.to ? acts[i]! : null;
	return null;
}

/** Metres driven in an act. `world` has to stand at that second for a borrowed place. */
export function metres(act: Act, world: World, time: number): number {
	if (act.does === 'stand') return act.u;
	if (act.does === 'drive') return driven(act.table, time - act.from);
	const { now } = world;
	return now.run[act.who]! + reach(world, act.who) - now.s[act.who]!;
}

export function speedIn(act: Act, world: World, time: number): number {
	if (act.does === 'stand') return 0;
	if (act.does === 'drive') return speed(act.table, time - act.from);
	return Math.max(world.now.v[act.who]! + world.now.a[act.who]! * world.into, 0);
}

/** Where the body is in an act. */
export function placeIn(
	act: Act,
	world: World,
	size: Wheelbase,
	time: number,
	out: Pose = newPose(),
	/** Metres further on. */
	by = 0
): Pose {
	const shift = act.does === 'slot' ? null : act.shift;
	return bodyAt(world.plan, act.route, metres(act, world, time) + by, size, shift, out);
}
