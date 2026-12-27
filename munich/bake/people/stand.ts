// From the pose of the source to that of the city: metres, face to -z, 1.76 m tall, arms hanging
// with the palms to the thighs, every joint exactly where motion/bones.ts has it, and the eyes
// where the shaders look for them. Limbs keep their own thickness; only their length is fitted.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { EYE } from '../../engine/people/models/grow/face';
import { JOINT } from '../../engine/people/motion/bones';
import { rested } from './fingers';
import { BODY, ballOf, joint, type Part, PARTS, POINTS, type Source } from './source';

const TALL = 1.76;
const N = PARTS.length;
const at = (name: Part) => PARTS.indexOf(name);
const v = (p: readonly number[]) => new Vector3(p[0], p[1], p[2]);
const soft = (a: number, b: number, x: number) => {
	const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** Everything measured on one body once, so that a small change of shape can go the same way. */
type Arm = {
	joints: [Vector3, Vector3, Vector3];
	/** Turns of the upper arm, of the elbow and of the wrist, and the twist along the forearm. */
	turns: [Quaternion, Quaternion, Quaternion];
	axis: Vector3;
	twist: number;
	/** What is left to go to reach JOINT, at shoulder, elbow and wrist. */
	left: [Vector3, Vector3, Vector3];
};
export type Frame = {
	scale: number;
	low: number;
	arms: [Arm, Arm];
	/** Hip, knee and ankle, and how far each has to go. */
	legs: [Vector3, Vector3][][];
	/** The eye as it is, and by how much the head is made broader and higher. */
	head: { eye: Vector3; k: number; high: number };
	neck: [number, number];
	/** Half the breadth of the shoulders as it is. */
	wide: number;
};

/** Share of what rises above the collar bones that goes down with the arms. */
const SINKS = 0.62;
const SIDES = ['l', 'r'] as const;
const target = (bone: keyof typeof JOINT) => v(JOINT[bone]);

/** The turn that brings one direction, and a second one across it, to two others. */
function frameTurn(a: Vector3, across: Vector3, b: Vector3, to: Vector3): Quaternion {
	const basis = (d: Vector3, c: Vector3) => {
		const y = d.clone().normalize();
		const x = c.clone().addScaledVector(y, -c.dot(y)).normalize();
		return new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y));
	};
	const m = basis(b, to).multiply(basis(a, across).transpose());
	return new Quaternion().setFromRotationMatrix(m);
}

function armOf(s: Source, p: Float64Array, side: 'l' | 'r'): Arm {
	const own = side === 'l' ? 'L' : 'R';
	const k = side === 'l' ? -1 : 1;
	const get = (name: string) => v(joint(s, p, `${side}-${name}`));
	const [S, E, W] = [get('shoulder'), get('elbow'), get('hand')];
	const [A, F, H] = [target(`upper${own}`), target(`fore${own}`), target(`hand${own}`)];
	const upper = new Quaternion().setFromUnitVectors(
		E.clone().sub(S).normalize(),
		F.clone().sub(A).normalize()
	);
	const down = H.clone().sub(F).normalize();
	const fore = new Quaternion().setFromUnitVectors(
		W.clone().sub(E).applyQuaternion(upper).normalize(),
		down
	);
	// Elbow first about its own joint, in the place it has before the shoulder turns.
	const elbow = upper.clone().invert().multiply(fore).multiply(upper);
	const whole = upper.clone().multiply(elbow);
	const along = get('finger-3-1').sub(W);
	const across = get('finger-2-1').sub(get('finger-5-1'));
	// The palm looks to the thigh and a little back, as an arm hangs of itself.
	const hand = frameTurn(along, across, v([-0.09 * k, -1, -0.06]), v([-0.32 * k, 0, -1]));
	let wrist = whole.clone().invert().multiply(hand);
	const axis = W.clone().sub(E).normalize();
	// The part of the wrist's turn that goes round the forearm is spread along it.
	const dot = axis.dot(new Vector3(wrist.x, wrist.y, wrist.z));
	let twist = 2 * Math.atan2(dot, wrist.w);
	if (twist > Math.PI) twist -= 2 * Math.PI;
	if (twist < -Math.PI) twist += 2 * Math.PI;
	wrist = wrist.multiply(new Quaternion().setFromAxisAngle(axis, -twist));
	const e = E.clone().sub(S).applyQuaternion(upper).add(S);
	const w = W.clone().sub(E).applyQuaternion(whole).add(e);
	return {
		joints: [S, E, W],
		turns: [upper, elbow, wrist],
		axis,
		twist,
		left: [A.sub(S), F.sub(e), H.sub(w)]
	};
}

const STILL = new Quaternion();
const part = (q: Quaternion, share: number) => STILL.clone().slerp(q, share);

/**
 * Chin to crown on a body of 1.76 m: 232 mm of a man of 1.76 m and 218 mm of a woman of 1.63 m (US
 * Army survey, Natick 1988), whose whole body the city makes smaller. Children are as large here.
 */
const HIGH = { male: 0.231, female: 0.23 };
/** The skulls of the source are long: 199 mm is the mean of men there, and 187 of women. */
export const DEEP = 0.95;

/** Metres in the city's directions, nothing bent yet. */
function turned(p: Float64Array, scale: number, low: number): Float64Array {
	const out = new Float64Array(p.length);
	for (let i = 0; i < p.length; i += 3) {
		out[i] = -p[i]! * scale;
		out[i + 1] = (p[i + 1]! - low) * scale;
		out[i + 2] = -p[i + 2]! * scale;
	}
	return out;
}

/** From the lowest point of the chin, in the middle of the jaw, to the crown. */
function headHigh(s: Source, p: Float64Array): number {
	const jaw = joint(s, p, 'jaw');
	let [low, high] = [Infinity, -Infinity];
	for (let i = 0; i < BODY; i++) {
		const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
		high = Math.max(high, y);
		// The front of the chin, where the skin still looks ahead.
		if (Math.abs(x) < 0.004 && z < jaw[2] - 0.004 && s.held[i * N + at('head')]! > 0.9)
			low = Math.min(low, y);
	}
	return high - low;
}

function measure(s: Source, raw: Float64Array, sex: 'male' | 'female'): Frame {
	let [low, high] = [Infinity, -Infinity];
	for (let i = 0; i < BODY; i++) {
		low = Math.min(low, raw[i * 3 + 1]!);
		high = Math.max(high, raw[i * 3 + 1]!);
	}
	const scale = TALL / (high - low);
	const p = rested(s, turned(raw, scale, low));
	const eye = v(ballOf(s, p).at);
	const legs = SIDES.map((side) => {
		const own = side === 'l' ? 'L' : 'R';
		return (
			[
				['upper-leg', `thigh${own}`],
				['knee', `shin${own}`],
				['ankle', `foot${own}`]
			] as const
		).map(([name, bone]): [Vector3, Vector3] => {
			const from = v(joint(s, p, `${side}-${name}`));
			return [from, target(bone).sub(from)];
		});
	});
	const arms = SIDES.map((side) => armOf(s, p, side)) as [Arm, Arm];
	return {
		...{ scale, low, arms, legs, wide: arms[1].joints[0].x },
		head: { eye, k: EYE[0] / eye.x, high: HIGH[sex] / headHigh(s, p) },
		neck: [joint(s, p, 'neck')[1], joint(s, p, 'head')[1]]
	};
}

function hang(p: Vector3, arm: Arm, held: Float32Array, own: 'L' | 'R'): Vector3 {
	const hand = held[at(`hand${own}`)]!;
	const fore = hand + held[at(`fore${own}`)]!;
	const all = fore + held[at(`upper${own}`)]!;
	if (all <= 0) return p;
	const [S, E, W] = arm.joints;
	const long = E.distanceTo(W);
	const along = Math.min(Math.max(p.clone().sub(E).dot(arm.axis) / long, 0), 1);
	const up = Math.min(
		Math.max(p.clone().sub(S).dot(E.clone().sub(S)) / S.distanceToSquared(E), 0),
		1
	);
	const twist = arm.twist * Math.max(soft(0.05, 0.95, along) * fore, hand);
	const q = p.clone().sub(W);
	q.applyQuaternion(new Quaternion().setFromAxisAngle(arm.axis, twist));
	q.applyQuaternion(part(arm.turns[2], hand)).add(W);
	q.sub(E).applyQuaternion(part(arm.turns[1], fore)).add(E);
	q.sub(S).applyQuaternion(part(arm.turns[0], all)).add(S);
	const [a, b, c] = arm.left;
	q.addScaledVector(a.clone().lerp(b, up), held[at(`upper${own}`)]!);
	q.addScaledVector(b.clone().lerp(c, along), held[at(`fore${own}`)]!);
	return q.addScaledVector(c, hand);
}

/** How far the trunk has to go at a height, between the hips and the shoulders. */
function trunkWay(f: Frame, p: Vector3): Vector3 {
	const [hip, off] = f.legs[1]![0]!;
	const [S] = f.arms[1].joints;
	const [A] = f.arms[1].left;
	const t = (p.y - hip.y) / (S.y - hip.y);
	const wide = (A.x / f.wide) * soft(0.55, 0.95, t) * soft(0.03, f.wide, Math.abs(p.x));
	return new Vector3(p.x * wide, off.y + (A.y - off.y) * t, off.z + (A.z - off.z) * soft(0, 1, t));
}

/** Brings every point of a body to where the city's stands. */
export function stand(s: Source, raw: Float64Array, how: Frame | 'male' | 'female') {
	const f = typeof how === 'string' ? measure(s, raw, how) : how;
	const p = rested(s, turned(raw, f.scale, f.low));
	const out = new Float64Array(POINTS * 3);
	const { eye, k, high } = f.head;
	for (let i = 0; i < POINTS; i++) {
		const held = s.held.subarray(i * N, (i + 1) * N);
		const from = v([p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!]);
		const now = hang(hang(from.clone(), f.arms[0], held, 'L'), f.arms[1], held, 'R');
		const way = trunkWay(f, from);
		now.addScaledVector(way, held[at('hips')]! + held[at('chest')]!);
		const atHead = new Vector3(
			from.x * (k - 1),
			(from.y - eye.y) * high + EYE[1] - from.y,
			(from.z - eye.z) * high * DEEP + EYE[2] - from.z
		);
		const up = soft(f.neck[0] - 0.02, f.neck[1], from.y);
		now.addScaledVector(atHead, held[at('head')]!);
		now.addScaledVector(way.lerp(atHead, up), held[at('neck')]!);
		for (const [n, own] of (['L', 'R'] as const).entries()) {
			const [hip, knee, foot] = f.legs[n]!;
			const [a, b, c] = [hip!, knee!, foot!];
			const t = Math.min(Math.max((a[0].y - from.y) / (a[0].y - b[0].y), 0), 1);
			const u = Math.min(Math.max((b[0].y - from.y) / (b[0].y - c[0].y), 0), 1);
			now.addScaledVector(a[1].clone().lerp(b[1], t), held[at(`thigh${own}`)]!);
			now.addScaledVector(b[1].clone().lerp(c[1], u), held[at(`shin${own}`)]!);
			now.addScaledVector(c[1], held[at(`foot${own}`)]!);
		}
		// The source holds its arms up, and its shoulders with them: as the arms come down so does the
		// slope from the neck to the shoulder.
		const slope = held[at('chest')]! + held[at('neck')]! * (1 - up);
		const off = Math.hypot(now.x, now.z - 0.02);
		now.y -= SINKS * Math.max(now.y - 1.44, 0) * soft(0.05, 0.1, off) * slope;
		now.toArray(out, i * 3);
	}
	return { out, frame: f };
}
