// Where a hand has to be to do what it is asked: the wrist, the way the hand lies and the bends of
// its fingers. Everything is told in the body's frame and for a right hand; a left one is asked in
// the mirror.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp } from '../../move/wish';
import { BODY } from './bones';
import type { Does } from './doing';
import type { Fingers } from './figure';
import { blend, DEEP, grip, HOLDS, SLANT } from './hand/holds';

/** What the hand is asked, in the body's frame. */
export type Ask = {
	does: Does;
	at: Vector3;
	way: Vector3;
	/** Radius of what is held, in metres. */
	thick: number;
	/** The way the forearm comes from, as it was when the hand closed: a grip does not turn. */
	from: Vector3;
	/** The shoulder it hangs from, and where the eyes look: radians to the right, and up. */
	shoulder: Vector3;
	look: number;
	/** Swing of the arm in radians, ahead is positive, and the bend of its elbow. */
	swing: number;
	bend: number;
	/** 0 to 1: how much one sits, and the lap: where a hand lies on the thigh. */
	sits: number;
	lap: Vector3;
	/** Seconds this has been going on, for whatever moves by itself. */
	since: number;
	/** 0 open, 1 closed: the last part of a reach. */
	close: number;
};
export type Wrist = { at: Vector3; turn: Quaternion; fingers: Fingers };

export const newAsk = (): Ask => ({
	does: 'hang',
	at: new Vector3(),
	way: new Vector3(0, 1, 0),
	thick: 0,
	from: new Vector3(0, 0, -1),
	shoulder: new Vector3(...BODY.shoulder),
	...{ look: 0, swing: 0, bend: 0.2, sits: 0 },
	lap: new Vector3(0.12, 0.62, -0.3),
	...{ since: 0, close: 1 }
});

const [X, Y, Z, D, C] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const basis = new Matrix4();
/** Turns the hanging hand (fingers down, thumb ahead) to the axes a hand is told in. */
const HANGS = new Quaternion()
	.setFromRotationMatrix(
		new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(0, -1, 0), new Vector3(1, 0, 0))
	)
	.invert();

/** The turn that brings the hand's own axes to X, Y and Z. */
function laid(out: Quaternion): void {
	out.setFromRotationMatrix(basis.makeBasis(X, Y, Z)).multiply(HANGS);
}
/** The wrist, when a place of the hand (millimetres) is to be at `at`. */
function wristAt(at: Vector3, x: number, y: number, z: number, out: Vector3): void {
	out
		.copy(at)
		.addScaledVector(X, -x / 1000)
		.addScaledVector(Y, -y / 1000);
	out.addScaledVector(Z, -z / 1000);
}
const reject = (v: Vector3, axis: Vector3) => v.addScaledVector(axis, -v.dot(axis));

/** Around something round: the thumb up or towards the middle, the forearm behind the palm. */
function holds(ask: Ask, out: Wrist): void {
	X.copy(ask.way).normalize();
	if (X.x * 0.7 - X.y + X.z * 0.3 < 0) X.negate();
	D.copy(ask.from);
	const slant = clamp(Math.asin(clamp(D.dot(X), -1, 1)) * 0.6 - SLANT * 0.6, -0.5, 0.25);
	Y.copy(D);
	reject(Y, X);
	if (Y.lengthSq() < 0.01) Y.set(0, 0.2, -1).addScaledVector(X, -(0.2 * X.y - X.z));
	Y.normalize();
	// A forearm that comes from below or above does not bend the wrist all the way: the hand slants.
	Y.multiplyScalar(Math.cos(slant)).addScaledVector(X, Math.sin(slant)).normalize();
	reject(X, Y).normalize();
	Z.crossVectors(X, Y);
	laid(out.turn);
	const r = ask.thick * 1000;
	wristAt(ask.at, 0, 80, -(DEEP + r), out.at);
	grip(r, ask.close, out.fingers);
}

/** The first finger's tip on a button, the hand a little above it. */
function presses(ask: Ask, out: Wrist): void {
	Y.copy(ask.way).normalize().negate();
	Z.set(0.5, 1, 0.15);
	reject(Z, Y).normalize();
	// The finger comes down on it from above.
	Y.multiplyScalar(0.94).addScaledVector(Z, -0.34).normalize();
	reject(Z, Y).normalize();
	X.crossVectors(Y, Z);
	laid(out.turn);
	const back = 1 - ask.close;
	C.copy(ask.at).addScaledVector(ask.way, 0.03 * back - 0.002);
	wristAt(C, -34.9, 171.2, -30.3, out.at);
	out.fingers.set(HOLDS.point);
}

/** Flat on an edge or a surface; over a round edge the fingers hang down on the other side. */
function rests(ask: Ask, out: Wrist): void {
	Z.copy(ask.way).normalize();
	Y.copy(ask.from);
	reject(Y, Z);
	if (Y.lengthSq() < 0.03) Y.set(-0.25, 0, -1).addScaledVector(Z, Z.z + 0.25 * Z.x);
	Y.normalize();
	X.crossVectors(Y, Z);
	laid(out.turn);
	wristAt(ask.at, 0, 66, -DEEP - 1, out.at);
	if (ask.thick) grip(ask.thick * 1000, 0.62 * ask.close, out.fingers);
	else out.fingers.set(HOLDS.laid);
}

function thumbs(ask: Ask, out: Wrist): void {
	// It stays in the picture whichever way one looks for a car.
	const a = clamp(ask.look, -0.7, 0.9) + 0.42;
	const sway = 0.02 * Math.sin(ask.since * 2.1);
	out.at.set(Math.sin(a) * 0.5 + 0.02, 1.44 + sway, -Math.cos(a) * 0.5);
	X.set(0, -1, 0.12).normalize();
	Y.set(Math.sin(a + 0.55), 0.08, -Math.cos(a + 0.55));
	reject(Y, X).normalize();
	Z.crossVectors(X, Y);
	laid(out.turn);
	out.fingers.set(HOLDS.thumb);
}

function waves(ask: Ask, out: Wrist): void {
	const a = clamp(ask.look, -0.8, 0.8) + 0.4;
	const beat = Math.sin(ask.since * 11.5);
	out.at.set(Math.sin(a) * 0.46 + beat * 0.035, 1.56, -Math.cos(a) * 0.46);
	Y.set(beat * 0.34, 1, -0.12).normalize();
	Z.set(-Math.sin(a), 0, Math.cos(a));
	reject(Z, Y).normalize();
	X.crossVectors(Y, Z);
	laid(out.turn);
	blend(HOLDS.flat, HOLDS.spread, 0.6, out.fingers);
}

const [q, lap] = [new Quaternion(), { at: new Vector3(), turn: new Quaternion() }];
const [RIGHT, UP] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0)];
/** Nothing to do: arms swing against the legs, or lie on the thighs. */
function hangs(ask: Ask, out: Wrist): void {
	const { swing, bend, shoulder, sits } = ask;
	const fore = swing + bend;
	const [a, b] = [BODY.upper * 0.99, BODY.fore * 0.99];
	out.at.set(
		shoulder.x + 0.035 - 0.05 * Math.sin(Math.max(fore, 0)),
		shoulder.y - a * Math.cos(swing) - b * Math.cos(fore),
		shoulder.z - a * Math.sin(swing) - b * Math.sin(fore)
	);
	out.turn.setFromAxisAngle(RIGHT, fore + 0.06);
	out.turn.premultiply(q.setFromAxisAngle(UP, 0.42 - 0.2 * Math.min(bend, 1)));
	blend(HOLDS.rest, HOLDS.fist, clamp((bend - 0.4) * 0.75, 0, 0.7), out.fingers);
	if (sits < 0.001) return;
	// In the lap: the hand lies on the thigh, turned a little inward.
	Z.set(0.16, 1, -0.05).normalize();
	Y.set(-0.42, 0, -1);
	reject(Y, Z).normalize();
	X.crossVectors(Y, Z);
	laid(lap.turn);
	wristAt(ask.lap, 0, 70, -DEEP - 2, lap.at);
	out.at.lerp(lap.at, sits);
	out.turn.slerp(lap.turn, sits);
	blend(out.fingers, HOLDS.laid, sits, out.fingers);
}

const DO = { hang: hangs, hold: holds, press: presses, rest: rests, thumb: thumbs, wave: waves };
export function reachFor(ask: Ask, out: Wrist): Wrist {
	DO[ask.does](ask, out);
	return out;
}
