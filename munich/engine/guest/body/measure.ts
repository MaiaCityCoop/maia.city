// What the gate measures a body with: its shapes in every season, the size of its hand, how far a
// foot slips that should stand.
import { type BufferGeometry, Matrix4, Vector3 } from 'three';
import { BODY, PALM, PER_SIDE, right, WRIST } from './bones';
import { type Outfit, outfitFor } from './cloth/outfit';
import { type Doing, newDoing } from './doing';
import { Bones } from './figure';
import { buildShape, type Shape } from './shape';
import { type Body, bodyOf, newBody } from './somebody';

export const HZ = 60;
const shapes = new Map<string, Shape>();
export const shapeOf = (o: Outfit): Shape => {
	const key = JSON.stringify(o);
	const made = shapes.get(key) ?? buildShape(o);
	shapes.set(key, made);
	return made;
};
export const OUTFITS = [
	outfitFor('summer', 'clear'),
	outfitFor('autumn', 'clear'),
	outfitFor('spring', 'rain'),
	outfitFor('winter', 'snow')
];

const [hipX, hipY, hipZ] = BODY.hip;
const HIPS = [BODY.hip, [-hipX, hipY, hipZ]] as const;
const ANKLES = [
	[hipX, BODY.ankle, hipZ],
	[-hipX, BODY.ankle, hipZ]
] as const;
const p = new Vector3();
/** Where a place of the standing body is now, in the city. */
export const placed = (
	body: Body,
	bones: Bones,
	bone: number,
	at: readonly number[],
	out = p
): Vector3 =>
	out.set(at[0]!, at[1]!, at[2]!).applyMatrix4(bones.list[bone]!).applyMatrix4(body.world);

/** Somebody who walks north at `speed`, as the walker tells it. */
export function walks(doing: Doing, speed: number, time: number): void {
	const long = 0.74 + 0.61 * Math.min(Math.max((speed - 1.5) / 3.5, 0), 1);
	doing.goAhead = speed;
	doing.ahead = speed * time;
	doing.steps = (speed * time) / long;
	doing.eye.z = -doing.ahead;
	doing.eye.y = 1.7 + 0.011 * Math.cos(doing.steps * Math.PI * 2);
}

/** Tip, both edges across the knuckles and half the thickness there, in metres from the wrist. */
export function handOf(shape: Shape) {
	const at = shape.hand.attributes.position!;
	const { made, skinIndex, skinWeight } = shape.hand.attributes;
	let [tip, inner, outer, thick] = [9, 9, -9, 0];
	for (let i = 0; i < at.count; i++) {
		if (made!.getX(i)) continue;
		// Across the four knuckles: whatever the thumb's bones move is left out.
		let thumb = 0;
		for (let k = 0; k < 4; k++) {
			const bone = skinIndex!.getComponent(i, k) - PALM;
			if (bone >= 1 && bone <= 5) thumb += skinWeight!.getComponent(i, k);
		}
		const [x, y, z] = [at.getX(i) - WRIST[0], WRIST[1] - at.getY(i), at.getZ(i) - WRIST[2]];
		tip = Math.min(tip, -y);
		if (thumb > 0.02 || Math.abs(y - 0.082) > 0.006) continue;
		[inner, outer] = [Math.min(inner, z), Math.max(outer, z)];
		thick = Math.max(thick, Math.abs(x));
	}
	return { tip, inner, outer, thick };
}

/** For each stuff of the right shoe how many corners look away from its middle, less the others. */
export function shoesFace(g: BufferGeometry): Map<number, number> {
	const { position: at, normal, made, skinIndex } = g.attributes;
	const foot = [right('foot'), right('toes')];
	const middle = [BODY.hip[0] + 0.006, 0.02, -0.065];
	const out = new Map<number, number>();
	for (let i = 0; i < at!.count; i++) {
		if (!foot.includes(skinIndex!.getX(i))) continue;
		let away = 0;
		for (let k = 0; k < 3; k++)
			away += normal!.getComponent(i, k) * (at!.getComponent(i, k) - middle[k]!);
		const stuff = made!.getX(i);
		out.set(stuff, (out.get(stuff) ?? 0) + Math.sign(away));
	}
	return out;
}

/** Six seconds on foot: metres a standing foot slips in a step of time, and how deep it goes. */
export function walked(speed: number) {
	const [body, doing, bones] = [newBody(), newDoing(), new Bones()];
	const was = [new Vector3(), new Vector3()];
	const stood = [false, false];
	const on = [0, 0];
	let [slip, down, deepest] = [0, 0, 0];
	for (let i = 0; i < 6 * HZ; i++) {
		walks(doing, speed, i / HZ);
		bones.pose(bodyOf(body, doing, 1 / HZ));
		for (const s of [0, 1]) {
			const x = s ? -BODY.hip[0] : BODY.hip[0];
			const { t, tip } = body.feet[s]!;
			// What touches the ground: the heel first, then the whole sole, the ball last.
			const at = tip < 0 ? BODY.heel : -BODY.ball;
			const ball = placed(body, bones, right('foot') + s * PER_SIDE, [x, 0, at]);
			deepest = Math.min(deepest, ball.y);
			const planted = t >= 1 && at === on[s];
			on[s] = at;
			if (planted && stood[s] && i > HZ) {
				slip = Math.max(slip, Math.hypot(ball.x - was[s]!.x, ball.z - was[s]!.z));
				down++;
			}
			stood[s] = planted;
			was[s]!.copy(ball);
		}
	}
	return { slip, down, deepest };
}

const pole = (doing: Doing) => {
	const g = doing.hands[0];
	Object.assign(g, { does: 'hold', id: 7, thick: 0.017 });
	g.at.splice(0, 3, -0.34, 1.35, 0.36);
	g.way.splice(0, 3, 0, 1, 0);
};
/** Four seconds in a tram that brakes, turns and rocks: metres the palm slips on its pole, and how
 * far the pole is from where it runs through the hand. */
export function gripped() {
	const [body, doing, bones] = [newBody(), newDoing(), new Bones()];
	doing.on = 'tram';
	const inverse = new Matrix4();
	const palm = new Vector3();
	const first = new Vector3();
	let [slip, off] = [0, 0];
	for (let i = 0; i < 4 * HZ; i++) {
		const t = i / HZ;
		const turn = 0.2 * t;
		Object.assign(doing.floor, { x: 40 * Math.sin(turn), z: 40 * Math.cos(turn), y: 0 });
		Object.assign(doing.floor, { fx: Math.cos(turn), fz: -Math.sin(turn), fy: 0 });
		const sway = 0.09 * Math.sin(t * 3);
		doing.eyeAt(sway, 1.7, sway * 0.7);
		doing.eye.yaw += 0.3 * Math.sin(t);
		if (t > 0.5) pole(doing);
		bones.pose(bodyOf(body, doing, 1 / HZ));
		if (t < 1.8) continue;
		placed(body, bones, PALM, [WRIST[0] - 0.021, WRIST[1] - 0.074, WRIST[2]], palm);
		palm.applyMatrix4(inverse.copy(doing.frame()).invert());
		if (first.lengthSq() === 0) first.copy(palm);
		slip = Math.max(slip, palm.distanceTo(first));
		off = Math.max(off, Math.hypot(palm.x - 0.34, palm.z + 0.36));
	}
	return { slip, off };
}

/** How far a knee is bent the wrong way: above nothing the shin's front looks ahead of the thigh's. */
export function bendOf(bones: Bones, s: number): number {
	const shin = bones.list[right('shin') + s * PER_SIDE]!;
	const thigh = bones.list[right('thigh') + s * PER_SIDE]!;
	return new Matrix4().copy(thigh).invert().multiply(shin).elements[6]!;
}

/** The largest step in what is back and what is palm between corners at one place, and what the
 * ball of the thumb is taken for on its nail's side and on the other. */
export function thumbSkin({ hand, brush }: Shape) {
	const seam = new Map<string, number>();
	const [mean, count] = [
		[0, 0],
		[0, 0]
	];
	const { position } = hand.attributes;
	let apart = 0;
	brush.back.forEach((back, i) => {
		const [, along, up, finger] = brush.spot.slice(i * 4, i * 4 + 4) as [
			number,
			number,
			number,
			number
		];
		if (finger > 9) return;
		const at = [0, 1, 2].map((k) => position!.getComponent(i, k).toFixed(5)).join();
		apart = Math.max(apart, Math.abs((seam.get(at) ?? back) - back));
		seam.set(at, back);
		if (finger !== 0 || along < -5 || along > 25 || Math.abs(up) < 6) return;
		const side = up > 0 ? 0 : 1;
		mean[side]! += back;
		count[side]!++;
	});
	return { apart, back: mean[0]! / count[0]!, palm: mean[1]! / count[1]! };
}

/** Metres from a hip to its ankle: never more than the leg is long. */
export function legOf(body: Body, bones: Bones, s: 0 | 1): number {
	const hip = placed(body, bones, right('thigh') + s * PER_SIDE, HIPS[s], new Vector3());
	return hip.distanceTo(placed(body, bones, right('foot') + s * PER_SIDE, ANKLES[s]));
}

/** Of every corner: how long its normal is, the sum of its weights, and its highest bone. */
export function* corners(g: BufferGeometry): Generator<readonly [number, number, number]> {
	const { normal, skinIndex, skinWeight } = g.attributes;
	for (let i = 0; i < normal!.count; i++) {
		let [held, bone] = [0, 0];
		for (let k = 0; k < 4; k++) {
			held += skinWeight!.getComponent(i, k);
			bone = Math.max(bone, skinIndex!.getComponent(i, k));
		}
		yield [Math.hypot(normal!.getX(i), normal!.getY(i), normal!.getZ(i)), held, bone];
	}
}
