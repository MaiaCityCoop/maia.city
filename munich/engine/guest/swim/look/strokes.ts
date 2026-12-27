// The swimmer's own body for the eyes that ride on it: arms that reach, pull and come together
// again, seen from where the chin lies on the water. All hands are told around the eyes.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { BODY } from '../../body/bones';
import { type Arm, type Figure, newFigure } from '../../body/figure';
import { blend, HOLDS } from '../../body/hand/holds';
import type { Swimmer } from '../swimmer';

type V3 = readonly [x: number, y: number, z: number];
/** Where a hand is at a time of the stroke: right, up and back from the eyes; its turns. */
type Beat = { t: number; at: V3; roll: number; dip: number; in: number };

/** The breaststroke: glide, out, round and under the chin, and forward again. */
const BREAST: readonly Beat[] = [
	{ t: 0, at: [0.075, -0.17, -0.56], roll: 0.15, dip: 0, in: 0.05 },
	{ t: 0.16, at: [0.2, -0.17, -0.54], roll: 0.75, dip: 0.1, in: -0.25 },
	{ t: 0.32, at: [0.4, -0.23, -0.4], roll: 0.7, dip: 0.45, in: -0.3 },
	{ t: 0.46, at: [0.33, -0.33, -0.24], roll: -0.2, dip: 0.7, in: 0.6 },
	{ t: 0.58, at: [0.12, -0.27, -0.24], roll: -0.7, dip: 0.15, in: 0.45 },
	{ t: 0.74, at: [0.07, -0.18, -0.42], roll: -0.25, dip: -0.05, in: 0.12 },
	{ t: 1, at: [0.075, -0.17, -0.56], roll: 0.15, dip: 0, in: 0.05 }
];
/** The crawl: in ahead, down and back under the body, out at the hip and over the water. */
const CRAWL: readonly Beat[] = [
	{ t: 0, at: [0.13, -0.17, -0.55], roll: 0.1, dip: 0.12, in: 0 },
	{ t: 0.2, at: [0.17, -0.4, -0.42], roll: 0.1, dip: 0.9, in: 0.1 },
	{ t: 0.4, at: [0.12, -0.62, -0.05], roll: 0, dip: 1.5, in: 0.2 },
	{ t: 0.56, at: [0.27, -0.42, 0.36], roll: -0.4, dip: 1.7, in: 0 },
	{ t: 0.68, at: [0.42, -0.06, 0.24], roll: -0.7, dip: 1.5, in: 0.1 },
	{ t: 0.82, at: [0.4, 0.06, -0.16], roll: -0.2, dip: 0.8, in: 0.35 },
	{ t: 0.92, at: [0.24, 0.02, -0.44], roll: 0.1, dip: 0.35, in: 0.15 },
	{ t: 1, at: [0.13, -0.17, -0.55], roll: 0.1, dip: 0.12, in: 0 }
];
/** Lying still: the hands press the water down in small eights. */
const FLOAT: readonly Beat[] = [
	{ t: 0, at: [0.27, -0.22, -0.4], roll: 0.35, dip: 0.12, in: -0.1 },
	{ t: 0.5, at: [0.4, -0.26, -0.33], roll: -0.3, dip: 0.2, in: -0.35 },
	{ t: 1, at: [0.27, -0.22, -0.4], roll: 0.35, dip: 0.12, in: -0.1 }
];

type Now = { at: Vector3; roll: number; dip: number; in: number };
const now = (): Now => ({ at: new Vector3(), roll: 0, dip: 0, in: 0 });

/** The hand between two beats, on a curve that never stops at one. */
function beat(list: readonly Beat[], t: number, out: Now): Now {
	let i = 0;
	while (i < list.length - 2 && list[i + 1]!.t <= t) i++;
	const [b, c] = [list[i]!, list[i + 1]!];
	const a = list[i ? i - 1 : list.length - 2]!;
	const d = list[i + 2 < list.length ? i + 2 : 1]!;
	const k = (t - b.t) / (c.t - b.t);
	const curve = (p: number, q: number, r: number, s: number) =>
		q + 0.5 * k * (r - p + k * (2 * p - 5 * q + 4 * r - s + k * (3 * (q - r) + s - p)));
	const axis = (n: 0 | 1 | 2) => curve(a.at[n], b.at[n], c.at[n], d.at[n]);
	out.at.set(axis(0), axis(1), axis(2));
	out.roll = curve(a.roll, b.roll, c.roll, d.roll);
	out.dip = curve(a.dip, b.dip, c.dip, d.dip);
	out.in = curve(a.in, b.in, c.in, d.in);
	return out;
}

function mixed(a: Now, b: Now, t: number, out: Now): Now {
	out.at.lerpVectors(a.at, b.at, t);
	out.roll = a.roll + (b.roll - a.roll) * t;
	out.dip = a.dip + (b.dip - a.dip) * t;
	out.in = a.in + (b.in - a.in) * t;
	return out;
}

/** Fingers ahead and the palm down, from how a hand hangs: down, with the thumb ahead. */
const AHEAD = new Quaternion().setFromRotationMatrix(
	new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0))
);
const angles = new Euler(0, 0, 0, 'YXZ');
const turned = new Quaternion();
const X = new Vector3(1, 0, 0);

/** How far the trunk leans, the back bends and the neck looks up, of somebody who lies there. */
const LIES = { lean: -1.36, back: 0.16, neck: 0.42, head: 0.55 } as const;
const HIPS: V3 = [0, BODY.hips, 0];

/** The eyes of that trunk in the body's frame: each joint turns what lies above it. */
export const EYES: Vector3 = (() => {
	const p = new Vector3(0, BODY.eye, -0.085);
	const about = (y: number, z: number, angle: number) => {
		p.y -= y;
		p.z -= z;
		p.applyAxisAngle(X, angle);
		p.y += y;
		p.z += z;
	};
	about(BODY.skull, 0.005, LIES.head);
	about(BODY.neck, 0.015, LIES.neck);
	about(BODY.chest, 0.01, LIES.back);
	about(BODY.hips, 0, LIES.lean);
	return p;
})();

const [one, two, three, sum] = [now(), now(), now(), now()];

export class Strokes {
	readonly figure: Figure = newFigure();

	constructor() {
		const f = this.figure;
		f.hips.set(...HIPS);
		f.lean.setFromAxisAngle(X, LIES.lean);
		f.back.setFromAxisAngle(X, LIES.back);
		f.neck.setFromAxisAngle(X, LIES.neck);
		f.head.setFromAxisAngle(X, LIES.head);
	}

	private arm(arm: Arm, s: Swimmer, side: 0 | 1, time: number): void {
		beat(FLOAT, (time * 0.55 + side * 0.08) % 1, one);
		beat(BREAST, s.stroke, two);
		mixed(one, two, s.works, sum);
		if (s.crawls > 0.01) {
			beat(CRAWL, (s.stroke + side * 0.5) % 1, three);
			mixed(sum, three, s.crawls, sum);
		}
		arm.at.copy(sum.at).add(EYES);
		// Dipped down at the wrist, turned in or out, and rolled about the fingers' own way.
		angles.set(-sum.dip, sum.in, -sum.roll);
		arm.turn.copy(turned.setFromEuler(angles)).multiply(AHEAD);
		const high = Math.max(sum.at.y + 0.1, 0) * 5 * s.crawls;
		arm.pole.set(1, 0.25 + high, 0.35);
		arm.lift = 0.12;
		arm.reach = sum.at.z < -0.45 ? 0.16 : 0.05;
		blend(HOLDS.flat, HOLDS.laid, 0.35 + 0.4 * s.works, arm.fingers);
	}

	/** Legs that frog-kick, or beat, or trail. */
	private legs(s: Swimmer, time: number): void {
		const draws = Math.max(Math.sin((s.stroke - 0.36) * Math.PI * 2), 0) * s.works * (1 - s.crawls);
		this.figure.legs.forEach((leg, side) => {
			const beats = Math.sin(time * 12 + side * Math.PI) * 0.12 * s.crawls;
			leg.at.set(0.1 + draws * 0.24, HIPS[1] - 0.12 + beats - draws * 0.1, 0.86 - draws * 0.42);
			leg.pole.set(0.7 * draws + 0.1, -1, 0);
			leg.turn.setFromAxisAngle(X, -1.75 + draws * 0.9);
		});
	}

	/** The pose of this moment, and where that body lies in the city, eyes at the camera. */
	pose(
		s: Swimmer,
		cam: { x: number; y: number; z: number; yaw: number; pitch: number },
		time: number,
		scale: number,
		world: Matrix4
	): Figure {
		const { figure: f } = this;
		this.arm(f.arms[0], s, 0, time);
		this.arm(f.arms[1], s, 1, time);
		this.legs(s, time);
		// Under water the whole body goes where the eyes look; at the surface it lies level.
		const tips = Math.min(s.under / 0.5, 1) * Math.max(Math.min(cam.pitch, 0.6), -1);
		angles.set(tips, -cam.yaw, 0);
		world.makeRotationFromEuler(angles);
		world.scale(tmp.setScalar(scale));
		tmp.copy(EYES).applyMatrix4(world);
		world.setPosition(cam.x - tmp.x, cam.y - tmp.y, cam.z - tmp.z);
		return f;
	}
}
const tmp = new Vector3();
