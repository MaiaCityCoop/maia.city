// The one small function that takes what somebody is doing and gives their body. The eye is given:
// the trunk hangs from it, the legs reach from there to where the feet stand, and the arms to
// whatever the hands are asked to do. A state, what one does and a time step give the next state.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { inward, type Pose, newPose, outward } from '../../move/ride';
import { clamp, share, swing } from '../../move/wish';
import { BODY } from './bones';
import { type Doing, frameOf } from './doing';
import { ankleOf, type Foot, footNow, type Gait, type Home, newGait, plant, walkOn } from './feet';
import { type Arm, type Figure, type Leg, newFigure } from './figure';
import { bends, grips, type Hand, moves, newHand } from './hands';

export type Body = {
	figure: Figure;
	/** From the body's frame to the city's. */
	world: Matrix4;
	feet: readonly [Foot, Foot];
	gait: Gait;
	hands: readonly [Hand, Hand];
	/** Clockwise from ahead of the floor. */
	face: number;
	turning: boolean;
	/** 0 standing, 1 sitting, and how fast that changes. */
	sit: number;
	sitting: number;
	/** How low the lowest foot is, softly, and how much the knees give. */
	low: number;
	soft: number;
	/** Metres a sitting back has come forward after a hand that holds something far away. */
	bows: number;
	on: string | null;
	floor: Pose;
};

export function newBody(): Body {
	const gait = newGait();
	return {
		...{ figure: newFigure(), world: new Matrix4(), feet: gait.feet, gait },
		hands: [newHand(), newHand()],
		...{
			face: 0,
			turning: false,
			sit: 0,
			sitting: 0,
			low: 0,
			soft: 0,
			bows: 0,
			on: null,
			floor: newPose()
		}
	};
}

const v = (a: readonly [number, number, number]) => new Vector3(...a);
/** Where the eyes are in the body's frame, whatever happens. */
const EYES = new Vector3(0, 1.7, -0.045);
const TO_CHEST = new Vector3(0, BODY.chest - BODY.hips, 0.01);
const TO_NECK = new Vector3(0, BODY.neck - BODY.chest, 0.005);
const TO_SKULL = new Vector3(0, BODY.skull - BODY.neck, -0.01);
const TO_EYES = new Vector3(0, 1.7 - BODY.skull, -0.095);
const TO_HIP = v(BODY.hip).sub(new Vector3(0, BODY.hips, 0));
const TO_SHOULDER = v(BODY.shoulder).sub(new Vector3(0, BODY.chest, 0.01));
/** How high the hips stand on soft knees. */
const STANDS = BODY.hips - 0.012;

const [e1, q1, q2, look, gaze] = [
	new Euler(0, 0, 0, 'YXZ'),
	new Quaternion(),
	new Quaternion(),
	new Quaternion(),
	new Quaternion()
];
const [p1, p2, chest] = [new Vector3(), new Vector3(), new Vector3()];
const [frame, own] = [new Matrix4(), new Matrix4()];
const spot = { x: 0, y: 0, z: 0 };
const home: Home = { left: 0, ahead: 0, face: 0, apart: 0.1 };
/** The body's frame in that of the floor: right, up and back of the floor's middle. */
const root = new Vector3();
const ONE = new Vector3(1, 1, 1);

/** From a place of the floor to the body's frame. */
function toBody(body: Body, scale: number, left: number, up: number, ahead: number, out: Vector3) {
	const [x, z] = [-left - root.x, -ahead - root.z];
	const [sin, cos] = [Math.sin(body.face), Math.cos(body.face)];
	return out.set((x * cos + z * sin) / scale, (up - root.y) / scale, (z * cos - x * sin) / scale);
}

/** Stepping on or off something: what stood on one floor now stands on another. */
function change(body: Body, doing: Doing): void {
	if (body.on !== null) {
		const old = body.floor;
		const now = doing.floor;
		const turn = Math.atan2(old.fx, -old.fz) - Math.atan2(now.fx, -now.fz);
		for (const foot of body.feet) {
			for (const from of [true, false]) {
				if (from) outward(old, foot.fromLeft, foot.fromUp, foot.fromAhead, spot);
				else outward(old, foot.left, foot.up, foot.ahead, spot);
				inward(now, spot.x, spot.y, spot.z, spot);
				if (from) Object.assign(foot, { fromLeft: spot.x, fromUp: spot.y, fromAhead: spot.z });
				else Object.assign(foot, { left: spot.x, up: spot.y, ahead: spot.z });
			}
			foot.yaw += turn;
			foot.fromYaw += turn;
		}
		body.face += turn;
	}
	body.on = doing.on;
}

/** Which way the body faces: where it goes, where the seat looks, or after the eyes when they turn far. */
function facing(body: Body, doing: Doing, gazes: number, dt: number): void {
	const speed = Math.hypot(doing.goLeft, doing.goAhead);
	if (doing.sits) {
		body.face += swing(body.face, -doing.sits.face) * share(dt, 0.22);
		return;
	}
	if (speed > 0.25) {
		const way = swing(gazes, Math.atan2(-doing.goLeft, doing.goAhead));
		// Backwards one walks backwards, and sideways half turned.
		const back = Math.abs(way) > Math.PI / 2 + 0.2;
		const to = back ? swing(0, way + Math.PI) : way;
		body.face += swing(body.face, gazes + clamp(to, -0.7, 0.7)) * share(dt, 0.16);
		return;
	}
	const off = swing(body.face, gazes);
	if (Math.abs(off) > 0.95) body.turning = true;
	if (Math.abs(off) < 0.08) body.turning = false;
	if (body.turning) body.face += off * share(dt, 0.25);
}

/** Hips are lowest when both feet share the ground, and a runner's knees stay bent. */
const dips = ({ steps, speed, going }: Gait): number =>
	Math.min(going * 1.6, 1) *
	(0.012 + 0.039 * (1 - Math.cos(steps * Math.PI * 2)) + 0.03 * clamp((speed - 1.8) / 1.5, 0, 1));

/** The trunk hangs from the eyes: a neck, a bent back and hips that stand or sit. */
function hang(body: Body, doing: Doing, scale: number, dt: number): void {
	const { figure: f, gait } = body;
	const push = Math.hypot(doing.pushLeft, doing.pushAhead);
	body.soft += (clamp(push * 0.022, 0, 0.055) - body.soft) * share(dt, 0.15);
	const down = clamp(-e1.x, 0, 1.5);
	const mid = 4 * body.sit * (1 - body.sit);
	const run = clamp((gait.speed - 1.5) / 3, 0, 1);
	// Somebody whom a curve carries off their feet leans from the feet, not from the neck.
	toBody(body, scale, doing.left, 0, doing.ahead, p1);
	const standing = 1 - body.sit;
	const tilt = clamp((EYES.z - p1.z) / 1.6, -0.22, 0.22) * standing;
	const over = clamp((EYES.x - p1.x) / 1.6, -0.22, 0.22) * standing;
	const beat = Math.cos(gait.steps * Math.PI) * gait.going;
	e1.set(e1.x, clamp(e1.y, -1.7, 1.7), e1.z);
	const { x: pitch, y: turn } = e1;
	const lean = 0.03 + 0.03 * gait.going + 0.13 * run + 0.42 * mid + 0.05 * down * standing - tilt;
	f.lean.setFromEuler(e2.set(-lean, 0.05 * beat, -over - 0.02 * beat));
	f.back.setFromEuler(e2.set(-0.16 * down - 0.04 * run, turn * 0.22 - 0.09 * beat, 0));
	f.neck.setFromEuler(e2.set(pitch * 0.32, turn * 0.34, 0));
	q1.copy(f.lean).multiply(f.back);
	q2.copy(q1).multiply(f.neck);
	f.head.copy(q2).invert().multiply(gaze);
	const { hips } = f;
	// On a seat the trunk stays, however the head turns: the eyes go round on the neck instead.
	hips.copy(EYES).sub(
		p1
			.copy(TO_EYES)
			.applyQuaternion(gaze)
			.lerp(TO_EYES, body.sit * 0.95)
	);
	hips.sub(p1.copy(TO_SKULL).applyQuaternion(q2));
	hips.sub(p1.copy(TO_NECK).applyQuaternion(q1));
	hips.sub(p1.copy(TO_CHEST).applyQuaternion(f.lean));
	hips.x += 0.016 * beat;
	// The picture's eye does not come forward with a nodding head as a real one does. So that
	// whoever looks down finds themselves there, the body comes forward instead.
	hips.z -= 0.05 + 0.01 * Math.sin(down) + body.bows;
	const low = Math.min(...LOWS(body, scale));
	body.low += (low - body.low) * share(dt, 0.09);
	const stand = STANDS + Math.min(body.low, 0) - body.soft - dips(gait);
	if (!doing.sits) hips.y = Math.min(hips.y, stand);
	else {
		const { at, high } = doing.sits;
		toBody(body, scale, at[0], at[1] + high, at[2], p1);
		const seat = p1.y + 0.08;
		const from = Math.min(hips.y, stand);
		hips.y = from + (Math.max(seat, hips.y - 0.12 * body.sit) - from) * body.sit;
	}
	chest.copy(TO_CHEST).applyQuaternion(f.lean).add(hips);
}
const e2 = new Euler(0, 0, 0, 'YXZ');
const lows = [0, 0];
/** Heights of both floors under the feet, in the body's frame. */
function LOWS(body: Body, scale: number): number[] {
	body.feet.forEach((foot, s) => {
		lows[s] = toBody(body, scale, foot.left, foot.up, foot.ahead, p2).y;
	});
	return lows;
}

const now = { left: 0, up: 0, ahead: 0, yaw: 0 };
const ankle = { x: 0, y: 0, z: 0 };
const REACH = (BODY.thigh + BODY.shin) * 0.998;
function legs(body: Body, scale: number): void {
	const { figure: f } = body;
	for (const s of [0, 1] as const) {
		const foot = body.feet[s];
		const leg: Leg = f.legs[s];
		const side = s ? -1 : 1;
		footNow(foot, now);
		toBody(body, scale, now.left, now.up, now.ahead, p1);
		const yaw = -swing(body.face, now.yaw) - 0.11 * side;
		p2.set(TO_HIP.x * side, TO_HIP.y, 0)
			.applyQuaternion(f.lean)
			.add(f.hips);
		// A leg that is too short for its step lifts the heel until it reaches.
		let tip = foot.tip;
		const from = tip;
		for (let i = 0; i < 12; i++) {
			ankleOf(tip, ankle);
			leg.at.set(ankle.x, ankle.y, ankle.z).applyAxisAngle(UP, yaw).add(p1);
			if (leg.at.distanceTo(p2) < REACH || from < 0 || tip > 0.95) break;
			tip += 0.08;
		}
		leg.turn.setFromAxisAngle(UP, yaw).multiply(q1.setFromAxisAngle(RIGHT, -tip));
		leg.toes = Math.max(tip, 0) * (foot.t >= 1 ? 1 : 0.4);
		leg.pole.set(0.1 * side - Math.sin(yaw) * 0.8, 0.12, -1);
		if (s) mirror(leg.at, leg.turn, leg.pole);
	}
}
const [UP, RIGHT] = [new Vector3(0, 1, 0), new Vector3(1, 0, 0)];

/** What is left becomes right: the figure tells both sides as right ones. */
function mirror(at: Vector3, turn: Quaternion, pole: Vector3): void {
	at.x = -at.x;
	pole.x = -pole.x;
	turn.y = -turn.y;
	turn.z = -turn.z;
}

/** Farther than this no arm reaches, and closer than that a hand that let go reaches again. */
const FAR = 0.69;
const NEAR = 0.6;
/** From here on the back follows a hand that holds, so far at the most. */
const EASY = 0.585;
const BOWS = 0.13;
function arms(body: Body, doing: Doing, scale: number, dt: number): void {
	const { figure: f, gait, sit } = body;
	let short = -1;
	q1.copy(f.lean).multiply(f.back);
	for (const s of [0, 1] as const) {
		const hand = body.hands[s];
		const { ask, from, now: wrist } = hand;
		const grasp = doing.hands[s];
		const side = s ? -1 : 1;
		const arm: Arm = f.arms[s];
		p2.copy(TO_SHOULDER);
		p2.x *= side;
		ask.shoulder.copy(p2).applyQuaternion(q1).add(chest);
		ask.shoulder.x *= side;
		const { at, way } = grasp;
		toBody(body, scale, at[0], at[1], at[2], ask.at);
		toBody(body, scale, at[0] + way[0], at[1] + way[1], at[2] + way[2], ask.way).sub(ask.at);
		ask.at.x *= side;
		ask.way.x *= side;
		ask.thick = grasp.thick / scale;
		const held = hand.does !== 'hang' && hand.id === grasp.id;
		const own = grasp.does === 'wave' || grasp.does === 'thumb' || grasp.does === 'hang';
		const gap = ask.at.distanceTo(ask.shoulder);
		// Whoever sits bows to what is a little too far, a rider to the bars.
		const bow = sit > 0.5 ? BOWS - body.bows : 0;
		const can = own || gap < (held ? FAR : NEAR) + bow;
		if (can && !own && sit > 0.5) short = Math.max(short, gap - EASY);
		const does = can ? grasp.does : 'hang';
		if (does !== hand.does || (does !== 'hang' && grasp.id !== hand.id)) {
			from.at.copy(wrist.at);
			from.turn.copy(wrist.turn);
			from.fingers.set(wrist.fingers);
			Object.assign(hand, { does, id: grasp.id, t: 0, since: 0, lasts: 0 });
		}
		ask.does = does;
		grips(hand, body.face, side, dt);
		ask.look = -e1.y * side;
		ask.sits = sit * sit * (3 - 2 * sit);
		ask.swing =
			Math.sin(gait.steps * Math.PI) * side * gait.going * (0.24 + 0.09 * gait.speed) - 0.02;
		ask.bend = 0.2 + 0.12 * gait.going + 1.15 * clamp((gait.speed - 2) / 1.8, 0, 1);
		const leg = f.legs[s];
		p1.set(TO_HIP.x, f.hips.y - 0.05, f.hips.z);
		ask.lap.copy(p1).addScaledVector(p2.subVectors(leg.at, p1).setY(0).normalize(), 0.27);
		ask.lap.x += 0.03;
		ask.lap.y += 0.098;
		moves(hand, dt);
		bends(arm, hand);
	}
	body.bows += (clamp(body.bows + short, 0, BOWS) - body.bows) * share(dt, 0.08);
}

/** Sitting down begins and ends softly: a spring that does not swing. */
function settle(body: Body, to: number, dt: number): void {
	const n = Math.max(1, Math.ceil(dt / 0.02));
	for (let i = 0; i < n; i++) {
		body.sitting += (64 * (to - body.sit) - 16 * body.sitting) * (dt / n);
		body.sit = clamp(body.sit + (body.sitting * dt) / n, 0, 1);
	}
}

/** `scale` is how tall somebody is against 1.80 m. */
export function bodyOf(body: Body, doing: Doing, dt: number, scale = 1): Figure {
	const { floor, eye } = doing;
	const first = body.on === null;
	if (body.on !== doing.on) change(body, doing);
	Object.assign(body.floor, floor);
	inward(floor, eye.x, eye.y, eye.z, spot);
	const gazes = eye.yaw - Math.atan2(floor.fx, -floor.fz);
	if (first) body.face = doing.sits ? -doing.sits.face : gazes;
	facing(body, doing, gazes, dt);
	settle(body, doing.sits ? 1 : 0, dt);
	const [sin, cos] = [Math.sin(body.face), Math.cos(body.face)];
	// The eyes are always at the same place of the body's frame.
	root.set(-spot.x + EYES.z * sin * scale, spot.y - EYES.y * scale, -spot.z - EYES.z * cos * scale);
	home.left = doing.left - EYES.z * scale * sin;
	home.ahead = doing.ahead + EYES.z * scale * cos;
	home.face = body.face;
	home.apart = (doing.on ? 0.15 : 0.1) * scale;
	if (doing.sits) {
		home.left = doing.sits.at[0] - 0.42 * sin;
		home.ahead = doing.sits.at[2] + 0.42 * cos;
	}
	if (first) plant(body.gait, home, doing);
	walkOn(body.gait, home, doing, dt);
	frameOf(floor, frame);
	own.compose(root, q1.setFromAxisAngle(UP, -body.face), ONE);
	body.world.multiplyMatrices(frame, own);
	// Where the eyes look, seen from the body.
	look.setFromEuler(e2.set(eye.pitch, -eye.yaw, -eye.roll));
	gaze.setFromRotationMatrix(body.world).invert().multiply(look);
	e1.setFromQuaternion(gaze);
	body.world.scale(p1.setScalar(scale));
	hang(body, doing, scale, dt);
	legs(body, scale);
	arms(body, doing, scale, dt);
	return body.figure;
}
