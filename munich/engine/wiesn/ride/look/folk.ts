// The other guests: the city's own people, dressed for the fair and brought into the way one sits
// on each ride. Arms that go up in the air are a piece of their own and turn at the shoulders.
import { Color, Matrix4, Vector3 } from 'three';
import type { Yard } from '../../look/yard';
import { Clay } from '../../look/clay';
import { armsOf, type Cut, legsOf, PAINT, trunkOf } from '../../../people/models/body';
import { type Hair, hairOf, headOf } from '../../../people/models/head';
import type { Shape, V3 } from '../../../people/models/shape';
import { B, moved, type Pose, solve } from '../../../people/motion/bones';
import { rider } from '../../rides/kit';
import type { Mate, Riding } from '../kinds';
import { featuresOf } from './face';
import type { Look } from '../../../people/wardrobe';
import { luck, soft } from '../pace';
import { lookOf, type Sits, type Sitting } from './close';
import { DOWN, type Manner } from './grips';
import { covered } from '../../crowd/clothes';

type Style = {
	cut: Cut;
	hair: Hair;
	legs: 'shorts' | 'trousers' | null;
	sleeves: 'short' | 'long';
	skin: number;
	locks: number;
	bottom: number;
	woman?: boolean;
};
export const STYLES: readonly Style[] = [
	{
		cut: 'shirt',
		hair: 'short',
		legs: 'shorts',
		sleeves: 'short',
		skin: 0xd9a585,
		locks: 0x3a2417,
		bottom: 0x5c4028
	},
	{
		cut: 'midi',
		hair: 'long',
		legs: 'trousers',
		sleeves: 'short',
		skin: 0xe2b496,
		locks: 0x8a6234,
		bottom: 0x3c5a42,
		woman: true
	},
	{
		cut: 'jacket',
		hair: 'short',
		legs: 'trousers',
		sleeves: 'long',
		skin: 0xc48a66,
		locks: 0x15110f,
		bottom: 0x26304a
	},
	{
		cut: 'shirt',
		hair: 'long',
		legs: 'trousers',
		sleeves: 'short',
		skin: 0xe0ae90,
		locks: 0x5a3820,
		bottom: 0x2c3a58,
		woman: true
	},
	{
		cut: 'midi',
		hair: 'bun',
		legs: 'trousers',
		sleeves: 'short',
		skin: 0xd8a482,
		locks: 0xb8904a,
		bottom: 0x2c4470,
		woman: true
	},
	{
		cut: 'shirt',
		hair: 'short',
		legs: 'trousers',
		sleeves: 'long',
		skin: 0x9a6a4a,
		locks: 0x1a1412,
		bottom: 0x4a463e
	}
];

const SIT: Pose = {
	shift: [0, -0.4, 0.02],
	hips: [0.04, 0, 0],
	thighL: [1.5, 0.14, 0],
	shinL: [-1.3, 0, 0],
	thighR: [1.5, -0.14, 0],
	shinR: [-1.22, 0, 0]
};
export const POSES: Record<Manner, Pose> = {
	rest: {
		...{ ...SIT, head: [-0.04, 0.3, 0], upperL: [0.32, 0, -0.1], foreL: [0.85, -0.45, 0.1] },
		...{ upperR: [0.4, 0, 0.12], foreR: [0.8, 0.5, -0.1] }
	},
	bar: {
		...{ ...SIT, chest: [0.04, 0, 0], upperL: [0.5, 0.1, -0.06], foreL: [0.95, 0, 0] },
		...{ upperR: [0.5, -0.1, 0.06], foreR: [0.95, 0, 0] }
	},
	wheel: {
		...{ ...SIT, chest: [-0.06, 0, 0], upperL: [0.62, 0, -0.06], foreL: [0.8, -0.1, 0] },
		...{ upperR: [0.74, 0, 0.06], foreR: [0.7, 0.1, 0] }
	},
	chain: {
		...{ ...SIT, shinL: [-0.95, 0, 0], shinR: [-0.85, 0, 0] },
		...{ upperL: [0.35, 0, -0.42], foreL: [2.05, 0, 0.35] },
		...{ upperR: [0.35, 0, 0.42], foreR: [2.05, 0, -0.35] }
	},
	rods: {
		...{ ...SIT, chest: [-0.04, 0, 0], upperL: [0.5, 0, -0.4], foreL: [1.25, 0.2, 0.2] },
		...{ upperR: [0.5, 0, 0.4], foreR: [1.25, -0.2, -0.2] }
	},
	horn: {
		...{ ...SIT, upperL: [0.55, 0, -0.2], foreL: [1.75, -0.5, 0.1] },
		...{ upperR: [0.6, 0, 0.2], foreR: [1.6, 0.55, -0.1] }
	},
	mat: {
		...{ ...SIT, chest: [0.12, 0, 0], thighL: [1.62, 0.1, 0], shinL: [-0.16, 0, 0] },
		...{
			thighR: [1.72, -0.1, 0],
			shinR: [-0.42, 0, 0],
			upperL: [0.55, 0, -0.1],
			foreL: [0.35, 0, 0]
		},
		...{ upperR: [0.5, 0, 0.1], foreR: [0.42, 0, 0] }
	}
};
/** Arms straight ahead of the shoulders: turned up or down from there. */
const AHEAD: Pose = {
	...SIT,
	upperL: [1.45, 0, -0.16],
	foreL: [0.22, 0, 0.1],
	upperR: [1.45, 0, 0.16],
	foreR: [0.22, 0, -0.1]
};
/** Where the shoulders of somebody sitting are, over the cushion. */
const SHOULDER = 0.6;

const facing = new Vector3();
const other = new Vector3();
/** A piece of clothing as the wardrobe cuts it, every corner that several faces share told once. */
type Piece = { corners: Shape['corners']; index: number[] };
const pieces = new Map<string, Piece>();
function piece(name: string, make: () => Shape): Piece {
	const known = pieces.get(name);
	if (known) return known;
	const [corners, index, seen] = [
		[] as Shape['corners'],
		[] as number[],
		new Map<string, number>()
	];
	for (const c of make().corners) {
		const { p, n } = c;
		const key = `${p[0].toFixed(4)},${p[1].toFixed(4)},${p[2].toFixed(4)},${c.paint},${n[0].toFixed(1)},${n[1].toFixed(1)},${n[2].toFixed(1)}`;
		let at = seen.get(key);
		if (at === undefined) {
			seen.set(key, (at = corners.length));
			corners.push(c);
		}
		index.push(at);
	}
	const made = { corners, index };
	pieces.set(name, made);
	return made;
}
const buildOf = ({ woman }: Style) => (woman ? 'woman' : undefined);
/** The pieces somebody wears, each cut once for all who wear the same. */
export const CUT = {
	legs: ({ legs }: Style) =>
		legs ? piece(`legs ${legs}`, () => covered(legsOf(legs, false))) : null,
	trunk: (s: Style) =>
		piece(`trunk ${s.cut} ${buildOf(s)}`, () => trunkOf(s.cut, false, buildOf(s))),
	head(s: Style, fine: boolean) {
		const face = (s.woman ? 3 : 0) + (STYLES.indexOf(s) % 2);
		return piece(`head ${fine} ${face}`, () => headOf(fine, face));
	},
	hair: ({ hair }: Style, fine: boolean) => piece(`hair ${hair} ${fine}`, () => hairOf(hair, fine)),
	arms: (s: Style, fine: boolean) =>
		piece(`arms ${s.sleeves} ${buildOf(s)} ${fine}`, () => armsOf(s.sleeves, fine, buildOf(s)))
};
/** Cuts everything piece by piece before the first guest sits down. */
export function* cutting(): Generator<void> {
	for (const style of STYLES)
		for (const make of Object.values(CUT))
			for (const fine of [true, false]) {
				make(style, fine);
				yield;
			}
}
/** Puts a posed piece into clay: from a face to the north into left, up, ahead of the cushion. */
function lay(
	c: Clay,
	{ corners, index }: Piece,
	bones: Matrix4[],
	hue: (paint: number) => [number, boolean]
): void {
	const first = c.corners;
	let paint = -1;
	for (const { p, n, hold, shade, paint: own } of corners) {
		if (own !== paint) {
			const [tint, dyed] = hue((paint = own));
			c.of(tint, 'paint', dyed);
		}
		const [a, b, share] = [bones[hold[0]]!, bones[hold[1]]!, hold[2]];
		const at = moved(a, p);
		facing.set(...n).transformDirection(a);
		if (share > 0) {
			at.lerp(moved(b, p), share);
			facing.lerp(other.set(...n).transformDirection(b), share).normalize();
		}
		c.corner([-at.x, at.y - DOWN, -at.z], [-facing.x, facing.y, -facing.z], [0, 0], shade);
	}
	for (const i of index) c.index.push(first + i);
}
/** A strip of colour on the skin, held by the head. */
function paste(c: Clay, edges: [V3, V3][], bone: Matrix4): void {
	const put = (p: V3): V3 => {
		const at = moved(bone, p);
		return [-at.x, at.y - DOWN, -at.z];
	};
	for (let i = 0; i + 1 < edges.length; i++) {
		const [[a, b], [d, e]] = [edges[i]!, edges[i + 1]!];
		c.leaf(put(a), put(b), put(e), put(d));
	}
}
function person(style: Style, pose: Pose, what: 'all' | 'bust' | 'arms', fine: boolean): Clay {
	const c = new Clay();
	const bones = solve(pose);
	const hue = (paint: number): [number, boolean] => {
		if (paint === PAINT.skin) return [style.skin, false];
		if (paint === PAINT.hair) return [style.locks, false];
		if (paint === PAINT.bottom) return [style.bottom, false];
		if (paint === PAINT.shirt || paint === PAINT.white) return [0xe8e2d4, false];
		if (paint === PAINT.top || paint === PAINT.open) return [0xffffff, true];
		if (paint === PAINT.eye) return [0x241a14, false];
		return [paint === PAINT.shoe ? 0x2a1d14 : 0x2c2622, false];
	};
	const wear = (p: Piece | null) => p && lay(c, p, bones, hue);
	if (what !== 'arms') {
		// Close by it is the face one looks at: clothes stay plain, the head is the finer one.
		wear(CUT.legs(style));
		wear(CUT.trunk(style));
		const head = CUT.head(style, fine);
		wear(head);
		wear(CUT.hair(style, fine));
		for (const { hue: tint, edges } of featuresOf(head, style, STYLES.indexOf(style)))
			paste(c.of(tint), edges, bones[B.head]!);
	}
	if (what !== 'bust') wear(CUT.arms(style, fine));
	return c;
}

type Item = { mate: Mate; body: number; arms: number; now: Sitting };
const none = new Vector3(0, 0, 0);
const [own, lift, seat] = [new Matrix4(), new Matrix4(), new Matrix4()];
/** How far arms are up, 0 to 1: they need a third of a second for it. */
export function cheer({ cheers }: Mate, time: number): number {
	if (!cheers) return 0;
	let n = 0;
	for (let k = 0; k < 5; k++) if (cheers(time + (k - 2) * 0.09)) n++;
	return soft(n / 5);
}

export class Folk {
	private readonly kinds = new Map<string, number>();
	private readonly items: Item[] = [];
	private readonly poses = new Map<Mate['body'], { time: number; m: Matrix4 }>();

	constructor(
		private readonly yard: Yard,
		readonly ride: Riding,
		private readonly into: Matrix4,
		/** How many ride elsewhere: everybody has a number of their own. */
		private readonly from: number,
		/** The share of seats that are taken. */
		private readonly full = 0.86
	) {}
	/** Dresses and seats everybody, one after the other. */
	*seated(): Generator<void, Sits[]> {
		const { yard, into, ride } = this;
		const all: Sits[] = [];
		for (const mate of ride.mates) {
			yield;
			// From afar they wear what is seen close by (close.ts).
			const look = lookOf(mate, ride.name);
			const style = styleOf(look);
			const pose = mate.pose ?? 'rest';
			const hue = new Color(look.colours[2]);
			const put = (kind: number) => {
				const at = mate.body.at(0, own).premultiply(into);
				return yard.put(kind, at, hue, true);
			};
			const cheers = !!mate.cheers;
			const body = put(this.kind(style, pose, cheers ? 'bust' : 'all'));
			const arms = cheers ? put(this.kind(style, pose, 'arms')) : -1;
			const now = {
				...{ who: this.from + all.length, at: new Matrix4(), far: 1e9, cheers: 0, there: false }
			};
			this.items.push({ mate, body, arms, now });
			all.push({ mate, ride, look });
		}
		return all;
	}
	private kind(style: number, pose: Manner, what: 'all' | 'bust' | 'arms'): number {
		const name = what === 'arms' ? `${style} arms` : `${style} ${pose} ${what}`;
		const known = this.kinds.get(name);
		if (known !== undefined) return known;
		const own = STYLES[style]!;
		const how = what === 'arms' ? AHEAD : POSES[pose];
		const near = person(own, how, what, true);
		const plain = person(own, how, what, false);
		const levels = [
			{ shape: near, until: 5 },
			{ shape: plain, until: 28 }
		];
		const far = what === 'arms' ? plain : rider(new Clay(), [0, 0, -0.02], style * 3 + 1);
		const made = this.yard.kind(...levels, { shape: far, until: what === 'arms' ? 28 : 165 });
		this.kinds.set(name, made);
		return made;
	}
	private at(body: Mate['body'], time: number): Matrix4 {
		let kept = this.poses.get(body);
		if (!kept) this.poses.set(body, (kept = { time: Number.NaN, m: new Matrix4() }));
		if (kept.time !== time) {
			body.at(time, kept.m);
			kept.time = time;
		}
		return kept.m;
	}
	/** Finds out where everybody is at a second; `into` leads to the field, where the eye is. */
	sit(time: number, open: boolean, eye: Vector3, out: Sitting[]): void {
		for (const { mate, now } of this.items) {
			now.there = open && (mate.sure || luck(mate.seed, mate.round(time), 7) < this.full);
			now.at.makeRotationY(mate.face ?? 0);
			now.at.setPosition(...(mate.seat as [number, number, number]));
			now.at.premultiply(this.at(mate.body, time)).premultiply(this.into);
			const e = now.at.elements;
			now.far = Math.hypot(
				e[12]! + e[4]! * 0.5 - eye.x,
				e[13]! + e[5]! * 0.5 - eye.y,
				e[14]! + e[6]! * 0.5 - eye.z
			);
			now.cheers = now.there ? cheer(mate, time) : 0;
			out.push(now);
		}
	}
	/** Moves the plain figures of all who are farther off than `near` metres. */
	update(time: number, near: number): void {
		for (const { mate, body, arms, now } of this.items) {
			// Nobody there, or somebody finer: a figure of no size, which stays at its seat.
			seat.copy(now.at);
			if (!now.there || now.far < near) seat.scale(none);
			this.yard.move(body, seat);
			if (arms < 0) continue;
			// From the bar before one up into the air, with a little life in them.
			const up = now.cheers;
			const wave = up * 0.13 * Math.sin(time * 5.3 + mate.seed);
			lift.makeRotationX(0.72 - 1.95 * up + wave);
			own.makeTranslation(0, SHOULDER, 0).multiply(lift).multiply(moveBack);
			this.yard.move(arms, own.premultiply(seat));
		}
	}
}
const moveBack = new Matrix4().makeTranslation(0, -SHOULDER, 0);
/** The plain figure that comes closest to what somebody wears. */
function styleOf({ woman, pieces, colours }: Look): number {
	const [skin = 0, hair = 0, , bottom = 0] = colours;
	const apart = (a: number, b: number) =>
		[16, 8, 0].reduce((n, s) => n + Math.abs(((a >> s) & 255) - ((b >> s) & 255)), 0);
	let [best, least] = [0, 1e9];
	STYLES.forEach((s, i) => {
		const skirt = pieces.some((p) => /dirndl|dress|midi|skirt/.test(p)) === (s.cut === 'midi');
		const far =
			(!!woman === !!s.woman ? 0 : 900) +
			(skirt ? 0 : 300) +
			(pieces.includes('breeches') === (s.legs === 'shorts') ? 0 : 200) +
			apart(skin, s.skin) * 0.8 +
			apart(hair, s.locks) +
			apart(bottom, s.bottom) * 0.6;
		if (far < least) [best, least] = [i, far];
	});
	return best;
}
