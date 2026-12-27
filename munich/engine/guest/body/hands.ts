// The two hands on their way: from where the last thing they did left them to the next, closing when
// they arrive, and a grip that stays as it closed.
import { Quaternion, Vector3 } from 'three';
import { clamp, ease, share } from '../../move/wish';
import { type Arm, newFingers } from './figure';
import { blend } from './hand/holds';
import { type Ask, newAsk, reachFor, type Wrist } from './reach';

export type Hand = {
	/** Where the last change found the hand, and how much of the way to the new place is done. */
	from: Wrist;
	now: Wrist;
	t: number;
	lasts: number;
	since: number;
	does: string;
	id: number;
	/** The way the forearm came from, in the floor's frame, when the hand closed. */
	held: Vector3;
	ask: Ask;
};

const newWrist = (): Wrist => ({
	at: new Vector3(0.22, 0.9, 0),
	turn: new Quaternion(),
	fingers: newFingers()
});
export const newHand = (): Hand => ({
	...{ from: newWrist(), now: newWrist(), t: 1, lasts: 0.5, since: 0, does: 'hang', id: 0 },
	held: new Vector3(),
	ask: newAsk()
});

const UP = new Vector3(0, 1, 0);
const p1 = new Vector3();
/** Where an elbow roughly is, seen from its shoulder. */
const ELBOW = new Vector3(0.09, -0.25, 0);

/** A closed hand stays as it closed; only when the body has turned far does it take a new grip. */
export function grips(hand: Hand, face: number, side: number, dt: number): void {
	const { ask, held } = hand;
	const { from } = ask;
	from.subVectors(ask.at, ask.shoulder).sub(ELBOW).normalize();
	from.x *= side;
	from.applyAxisAngle(UP, -face);
	if (hand.t < 1) held.copy(from);
	else if (held.angleTo(from) > 0.5) held.lerp(from, share(dt, 0.5)).normalize();
	from.copy(held).applyAxisAngle(UP, face);
	from.x *= side;
}

/** The hand on its way: it starts and ends without a jolt, and closes when it has arrived. */
export function moves(hand: Hand, dt: number): void {
	const { ask, from, now: wrist } = hand;
	hand.since += dt;
	ask.since = hand.since;
	ask.close = ease((hand.t - 0.7) / 0.3);
	reachFor(ask, wrist);
	if (hand.t >= 1) return;
	if (!hand.lasts) hand.lasts = clamp(0.34 + 0.62 * from.at.distanceTo(wrist.at), 0.36, 0.85);
	hand.t = Math.min(hand.t + dt / hand.lasts, 1);
	const k = ease(hand.t);
	const arc = Math.sin(Math.PI * k) * 0.12 * Math.min(from.at.distanceTo(wrist.at), 0.6);
	wrist.at.lerpVectors(from.at, wrist.at, k);
	// Around the body, not through it.
	wrist.at.x += arc * 0.7;
	wrist.at.z -= arc;
	wrist.turn.slerpQuaternions(from.turn, wrist.turn, k);
	blend(from.fingers, wrist.fingers, ease(hand.t * 1.25), wrist.fingers);
}

export function bends(arm: Arm, { ask, now: wrist }: Hand): void {
	arm.at.copy(wrist.at);
	arm.turn.copy(wrist.turn);
	arm.fingers.set(wrist.fingers);
	p1.subVectors(wrist.at, ask.shoulder);
	const far = p1.length();
	// What is hard to reach the shoulder helps with, and it rises with a raised arm.
	const help = clamp((far - 0.46) / 0.12, 0, 1);
	arm.reach = 0.34 * help * clamp(-p1.z / far, -0.3, 1);
	arm.lift = 0.3 * help * clamp(p1.y / far + 0.3, 0, 1) + 0.12 * clamp(p1.y / far, 0, 1);
	const up = clamp(p1.y / far + 0.75, 0, 1);
	arm.pole.set(0.22 + 0.3 * up, -0.25 - 0.75 * up, 1 - 0.55 * up);
}
