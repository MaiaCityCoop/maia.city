// The Bavaria: eighteen and a half metres of bronze on nine metres of stone. In a long robe with
// a skin over it, the wreath of oak held up in her left hand, the sword in her right, and the
// lion sitting beside her. She looks along +z; her left is +x.
import { Clay, type V3 } from '../look/clay';
import { BAVARIA } from '../site';
import { atOnce } from '../look/steps';
import { ball, limb, melt, type Rule, skinOf } from './nets';

const WREATH: V3 = [1.3, 17.62, 0.6];

/** The robe hangs in deep folds that open towards the ground, one knee pushing through. */
function robe([x, y, z]: V3): number {
	const t = Math.min(Math.max(y / 8.8, 0), 1);
	const round = Math.atan2(z, x);
	const fall = (1 - t) ** 0.7;
	// The folds swing from the hip she stands on over to the other foot.
	const swing = round * 9 + 1.1 * Math.sin(y * 0.42) + y * 0.24;
	const folds = (0.17 * Math.sin(swing) + 0.1 * Math.sin(swing * 2.1 + 1.3)) * (0.2 + fall);
	const [rx, rz] = [1.22 + 1.05 * fall + 0.12 * Math.sin(t * 3.1), 1.0 + 0.95 * fall];
	const far = Math.hypot(x / rx, z / rz);
	const side = (far - 1) * Math.min(rx, rz) - folds;
	const knee = limb([x, y, z], [0.72, 7.6, 0.75], [0.98, 4.9, 1.75], 0.95, 0.72);
	const shin = limb([x, y, z], [0.98, 4.9, 1.75], [1.15, 0.7, 1.75], 0.72, 0.5);
	return Math.max(melt(side, Math.min(knee, shin) - folds * 0.4, 0.5), y - 9.1, -y) * 0.75;
}
/** The overfold of the robe and the skin that is slung from the shoulder to the hip. */
function draped(p: V3): number {
	const [x, y, z] = p;
	const round = Math.atan2(z, x);
	const fur = 0.05 * Math.sin(x * 9 + y * 3) * Math.sin(y * 10 - x * 2);
	const hem = 6.3 - x * 0.75 + 0.35 * Math.sin(round * 4 + 0.6) + 0.18 * Math.sin(round * 11);
	// A bear's skin, gathered under the belt and widest at the hips, in shaggy tufts to its hem.
	const full = 1 + 0.3 * Math.sin(Math.min(Math.max((10.4 - y) / 3.4, 0), 1) * 2.4);
	const far = Math.hypot(x / (1.52 * full), z / (1.3 * full));
	const tufts = 0.09 * Math.sin(round * 13 + 2 * Math.sin(y * 2.6)) * Math.sin(y * 4.2 + round * 3);
	const skirt = Math.max((far - 1) * 1.36 - tufts - fur, y - 10.1, hem - y);
	const skin = limb(p, [1.0, 12.35, 0.75], [-1.25, 8.7, 0.95], 0.5, 0.62);
	return melt(skirt, skin - fur, 0.4) * 0.8;
}
function trunk(p: V3): number {
	let d = ball(p, [0, 10.9, 0.08], [1.5, 1.95, 1.08]);
	for (const side of [-1, 1])
		d = melt(d, ball(p, [side * 0.68, 11.35, 0.85], [0.62, 0.62, 0.55]), 0.35);
	d = melt(d, limb(p, [-1.5, 12.45, 0], [1.5, 12.5, 0], 0.6, 0.6), 0.7);
	d = melt(d, ball(p, [0, 9.0, 0], [1.28, 0.7, 1.05]), 0.5);
	// Her dress falls over the belt in small folds.
	const pleats = 0.05 * Math.sin(Math.atan2(p[2], p[0]) * 21 + p[1]);
	d = melt(d, ball(p, [0, 10.55, 0.05], [1.5, 1.0, 1.2]) - pleats, 0.3);
	return melt(d, limb(p, [0, 12.5, 0], [0, 13.75, 0.14], 0.56, 0.47), 0.4);
}
function head(p: V3): number {
	const [x, y, z] = p;
	let d = ball(p, [0, 14.62, 0.24], [0.76, 1.0, 0.86]);
	d = melt(d, ball(p, [0, 14.45, 1.05], [0.13, 0.26, 0.16]), 0.18);
	d = melt(d, ball(p, [0, 13.95, 0.82], [0.3, 0.22, 0.24]), 0.2);
	d = Math.max(
		d,
		-ball(p, [0.31, 14.68, 1.06], [0.15, 0.09, 0.13]),
		-ball(p, [-0.31, 14.68, 1.06], [0.15, 0.09, 0.13])
	);
	// Hair parted in the middle, drawn back into a long fall, and leaves of oak round it.
	const strands = 0.05 * Math.sin(Math.atan2(y - 14.6, x) * 17 + z * 5);
	const hair = Math.max(
		ball(p, [0, 14.86, 0.0], [0.95, 1.0, 1.0]) - strands,
		z - 0.72 + Math.abs(x) * 0.35
	);
	d = melt(d, hair, 0.08);
	d = melt(d, ball(p, [0, 15.72, -0.12], [0.62, 0.55, 0.66]) - strands, 0.25);
	d = melt(d, limb(p, [0, 14.4, -0.8], [0.15, 11.6, -1.1], 0.55, 0.32) - strands, 0.3);
	const crown = Math.hypot(Math.hypot(x, (z - 0.12) * 0.95) - 0.96, (y - 15.2 + z * 0.12) * 0.9);
	return Math.min(d, crown - 0.13 - 0.06 * Math.sin(Math.atan2(z, x) * 19));
}
function arms(p: V3, step: number): number {
	// Her elbow is as high as her brow, and the hand comes back over her head.
	let left = limb(p, [1.55, 12.5, 0], [3.35, 14.85, 0.2], 0.62, 0.46);
	left = melt(left, limb(p, [3.35, 14.85, 0.2], [2.25, 17.0, 0.5], 0.45, 0.3), 0.2);
	left = melt(left, ball(p, [2.12, 17.3, 0.56], [0.36, 0.4, 0.34]), 0.15);
	// The wreath stands on her hand, a ring of leaves as wide as a cart wheel.
	const [x, y, z] = [p[0] - WREATH[0], p[1] - WREATH[1], p[2] - WREATH[2]];
	const leaves = 0.07 * Math.sin(Math.atan2(y, x) * 23);
	left = Math.min(left, Math.hypot(Math.hypot(x, y) - 0.7, z) - 0.17 - leaves);
	// The right hand rests on the hilt before her belt; the blade lies along the lion's mane.
	let right = limb(p, [-1.6, 12.4, 0], [-2.35, 10.35, 0.35], 0.6, 0.47);
	right = melt(right, limb(p, [-2.35, 10.35, 0.35], [-1.0, 10.95, 1.5], 0.45, 0.3), 0.2);
	right = melt(right, ball(p, [-0.85, 11.0, 1.58], [0.36, 0.3, 0.32]), 0.12);
	// No thinner than the net that is cast from it can hold in one piece.
	const thin = Math.max(0.17, step * 0.75);
	const blade = limb(p, [-0.5, 11.35, 1.75], [-3.15, 8.75, 1.85], thin + 0.03, thin);
	const guard = limb(p, [-1.45, 10.75, 1.85], [-1.0, 10.3, 1.85], thin, thin);
	return Math.min(left, right, blade, guard);
}
/** He sits upright, shoulder to her hip, and looks the same way. */
function lion(p: V3): number {
	const [x, y, z] = p;
	let d = ball(p, [-3.35, 1.6, -1.15], [1.35, 1.7, 1.75]);
	d = melt(d, limb(p, [-3.3, 2.1, -0.8], [-3.15, 5.6, 0.5], 1.3, 1.1), 0.6);
	// Long locks, one over the other, from the crown of his head down to the chest.
	const round = Math.atan2(x + 3.1, z - 0.2);
	const lock =
		0.13 * Math.sin(round * 10 + 1.7 * Math.sin(y * 1.6)) +
		0.07 * Math.sin(y * 2.9 + round * 2) +
		0.04 * Math.sin(round * 23 + y * 3);
	d = melt(d, ball(p, [-3.08, 6.5, 0.5], [1.5, 1.95, 1.38]) - lock, 0.3);
	d = melt(d, ball(p, [-3.15, 4.75, 0.95], [1.32, 1.7, 1.12]) - lock, 0.35);
	let face = ball(p, [-3.0, 7.2, 1.65], [0.72, 0.86, 0.84]);
	// A long broad muzzle under a flat bridge, the chin beneath it, a brow over deep eyes.
	face = melt(face, limb(p, [-2.98, 7.3, 1.9], [-2.94, 6.95, 2.72], 0.36, 0.34), 0.22);
	face = melt(face, ball(p, [-2.94, 6.72, 2.55], [0.5, 0.3, 0.45]), 0.15);
	face = melt(face, ball(p, [-2.94, 6.36, 2.35], [0.3, 0.2, 0.34]), 0.12);
	face = melt(face, limb(p, [-3.5, 7.68, 2.02], [-2.5, 7.68, 2.02], 0.17, 0.17), 0.16);
	for (const side of [-1, 1]) {
		face = melt(face, ball(p, [-3.0 + side * 0.74, 8.05, 1.05], [0.25, 0.32, 0.2]), 0.12);
		face = Math.max(face, -ball(p, [-2.98 + side * 0.36, 7.42, 2.3], [0.15, 0.1, 0.2]));
		const at = -3.2 + side * 0.66;
		d = melt(d, limb(p, [at, 4.4, 0.95], [at, 0.55, 1.45], 0.78, 0.5), 0.3);
		d = melt(d, ball(p, [at, 0.34, 1.85], [0.6, 0.4, 0.78]), 0.15);
		d = melt(d, ball(p, [-3.35 + side * 1.05, 0.62, 0.35], [0.5, 0.6, 1.25]), 0.3);
	}
	return melt(d, face, 0.12);
}
const figure =
	(step: number): Rule =>
	(x, y, z) => {
		const p: V3 = [x, y, z];
		let d = lion(p);
		if (x > -3.6) {
			let she = melt(robe(p), draped(p), 0.15);
			if (y > 7.5) she = melt(she, trunk(p), 0.3);
			if (y > 11) she = Math.min(she, head(p));
			if (y > 7) she = melt(she, arms(p, step), 0.12);
			d = Math.min(d, she);
		}
		return Math.max(d, -y);
	};

/** Three steps and a high block with a moulding above and below, wider than it is deep. */
function pedestal(c: Clay): void {
	const [w, d, top] = [8.9, 7.6, BAVARIA.foot];
	const parts: [number, number, number][] = [
		[1.9, 0.5, 0],
		[1.3, 0.5, 0.5],
		[0.6, 0.45, 1],
		[0, top - 0.95, 1.45],
		[0.3, 0.3, top - 0.95],
		[0.75, 0.35, top - 0.65],
		[0.4, 0.3, top - 0.3]
	];
	for (const [more, to, from] of parts) {
		// Rain from the bronze has painted the ledges green.
		c.of(more === 0 ? 0xc2bcac : from > 5 || more > 1 ? 0x9fae9d : 0xb0b5a5, 'stone');
		const high = more === 0 ? to - from : to;
		c.box([0, from + high / 2, 0], [w - 1.6 + more, high, d - 1.6 + more]);
	}
	c.box([0, -1.2, 0], [w + 1.2, 2.4, d + 1.2]);
	// The bronze door through which one climbs up inside her is at the back; before it, her name.
	c.of(0x3a3128, 'bronze').box([0, 3.5, -(d - 1.6) / 2 - 0.03], [1.2, 2.3, 0.1]);
}

/** She takes a second to cast, so it goes slice by slice. */
export function* cast(step: number): Generator<void, Clay> {
	const c = new Clay();
	pedestal(c);
	const bronze = new Clay().of(0x3f4a40, 'bronze');
	yield* skinOf(bronze, figure(step), [-5.6, -0.3, -3.3], [3.5, 18.75, 3.2], step);
	// She and the lion together stand in the middle of the block.
	for (let i = 0; i < bronze.corners; i++) {
		bronze.p[i * 3]! += 0.75;
		bronze.p[i * 3 + 1]! += BAVARIA.foot;
	}
	const first = c.corners;
	const lists = [
		...[c.p, bronze.p, c.n, bronze.n, c.uv, bronze.uv],
		...[c.c, bronze.c, c.codes, bronze.codes]
	];
	// One by one: a call takes no hundred thousand arguments.
	for (let k = 0; k < lists.length; k += 2) {
		for (const v of lists[k + 1]!) lists[k]!.push(v);
		yield;
	}
	for (const i of bronze.index) c.index.push(i + first);
	return c;
}
/** All of her at once, for whoever has the time. */
export const statue = (step: number): Clay => atOnce(cast(step));

/** Highest and lowest point of her and her stone, for the gate. */
export function bavariaTop(): { top: number; low: number } {
	const ys = statue(0.3).p.filter((_, i) => i % 3 === 1);
	return { top: ys.reduce((a, b) => Math.max(a, b)), low: ys.reduce((a, b) => Math.min(a, b)) };
}
