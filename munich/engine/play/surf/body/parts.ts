// The skins of a body: trunk, arms, legs, feet, hands with fingers, head with ears. The same rings
// carry bare skin, neoprene or cloth; only the field below and the paint are different.
import { armOf, earOf, footOf, type Frame, headOf, legOf, palmOf, trunkOf } from './anatomy';
import { Field, type Lump, mirrored } from './field';
import { type Hold, type Mesh, type Ring, soft } from './grow';
import { B, type Bones, type V3 } from './skeleton';

const MELT = 0.015;
export type Fields = Record<'trunk' | 'armL' | 'armR' | 'legL' | 'legR' | 'head', Field> &
	Record<'handL' | 'handR' | 'footL' | 'footR' | 'earL' | 'earR' | 'shade', Field>;

/** Everything a body consists of, melted where it grows together; `more` is a layer around it. */
export function fieldsOf(
	f: Frame,
	bones: Bones,
	more = 0,
	melt = MELT,
	extra: Lump[] = []
): Fields {
	const [trunk, arm, leg] = [[...trunkOf(f), ...extra], armOf(f), legOf(f)];
	const other = (l: Lump[]) => l.map(mirrored);
	const make = (l: Lump[], m = melt, k = more) => new Field(l, m, k).pose(bones);
	const low = trunk.filter((l) => l.bone === B.pelvis);
	const high = trunk.filter((l) => l.bone === B.chest || l.bone === B.neck);
	const thigh = leg.slice(0, 3);
	return {
		trunk: make([
			...trunk,
			...arm.slice(0, 4),
			...other(arm.slice(0, 4)),
			...thigh,
			...other(thigh)
		]),
		armL: make([...arm, ...high]),
		armR: make([...other(arm), ...high]),
		legL: make([...leg, ...low]),
		legR: make([...other(leg), ...low]),
		head: make(headOf(f.woman), 0.012, 0),
		handL: make(palmOf(f.woman), 0.0095, Math.min(more, 0.004)),
		handR: make(other(palmOf(f.woman)), 0.0095, Math.min(more, 0.004)),
		footL: make(footOf(), 0.007, Math.min(more, 0.006)),
		footR: make(other(footOf()), 0.007, Math.min(more, 0.006)),
		...{ earL: make(earOf(), 0.004, 0), earR: make(other(earOf()), 0.004, 0) },
		// What throws shade on the rest: the big swellings only.
		shade: make([
			...[...trunk.slice(0, 3), headOf(f.woman)[0]!, arm[1]!, arm[4]!, leg[0]!, leg[5]!],
			...other([arm[1]!, arm[4]!, leg[0]!, leg[5]!])
		])
	};
}

const pair = (a: number, b: number, t: number): Hold =>
	t <= 0
		? [[a, 1]]
		: t >= 1
			? [[b, 1]]
			: [
					[a, 1 - t],
					[b, t]
				];

/** Trunk rings are held by hips, belly, chest and neck, one after the other. */
export function spine(y: number): Hold {
	if (y < 1.16) return pair(B.pelvis, B.belly, soft(1.0, 1.13, y));
	if (y < 1.42) return pair(B.belly, B.chest, soft(1.16, 1.34, y));
	return pair(B.chest, B.neck, soft(1.44, 1.54, y));
}
/** Towards the arms and the legs a point goes along with them. */
export function rehold(rest: V3, hold: Hold): Hold {
	const side = rest[0] < 0;
	const x = Math.abs(rest[0]);
	const arm = 0.62 * soft(0.12, 0.215, x) * soft(1.27, 1.4, rest[1]);
	const leg = 0.75 * soft(1.0, 0.86, rest[1]) * soft(0.0, 0.07, x);
	const [bone, share] =
		arm > leg ? [side ? B.upperL : B.upperR, arm] : [side ? B.thighL : B.thighR, leg];
	if (share < 0.01) return hold;
	return [...hold.map(([b, w]): [number, number] => [b, w * (1 - share)]), [bone, share]];
}
export function armHold(y: number, right: boolean): Hold {
	const [up, fore, hand] = right ? [B.upperR, B.foreR, B.handR] : [B.upperL, B.foreL, B.handL];
	if (y > 1.36) return pair(up, B.chest, 0.5 * soft(1.36, 1.47, y));
	if (y > 0.98) return pair(fore, up, soft(1.1, 1.19, y));
	return pair(hand, fore, soft(0.86, 0.97, y));
}
export function legHold(y: number, right: boolean): Hold {
	const [thigh, shin, foot] = right ? [B.thighR, B.shinR, B.footR] : [B.thighL, B.shinL, B.footL];
	if (y > 0.76) return pair(thigh, B.pelvis, 0.5 * soft(0.76, 0.95, y));
	if (y > 0.25) return pair(shin, thigh, soft(0.435, 0.565, y));
	return pair(foot, shin, soft(0.045, 0.15, y));
}

const TRUNK = [
	...[0.845, 0.86, 0.878, 0.898, 0.92, 0.945, 0.975, 1.005, 1.035, 1.065, 1.1, 1.14, 1.18],
	...[1.22, 1.26, 1.3, 1.335, 1.365, 1.395, 1.42, 1.4425, 1.465, 1.487, 1.507, 1.527]
];
const ARM = [
	...[0.89, 0.905, 0.925, 0.95, 0.985, 1.02, 1.055, 1.085, 1.11, 1.13, 1.15, 1.17, 1.195],
	...[1.23, 1.27, 1.31, 1.345, 1.375, 1.4, 1.42, 1.44, 1.46, 1.475, 1.488, 1.5]
];
const LEG = [
	...[0.06, 0.085, 0.112, 0.15, 0.2, 0.26, 0.32, 0.37, 0.41, 0.44, 0.465, 0.49, 0.515],
	...[0.545, 0.585, 0.635, 0.695, 0.755, 0.815, 0.87, 0.915]
];
export type Rows = { from?: number; to?: number };
/** Only rows between two heights, always a multiple of four and one, so far models close as well. */
function rows(list: readonly number[], { from = -9, to = 9 }: Rows): number[] {
	const kept = list.filter((y) => y > from && y < to);
	if (from > -9) kept.unshift(from);
	if (to < 9) kept.push(to);
	while ((kept.length - 1) % 4) {
		let [wide, at] = [0, 1];
		for (let i = 1; i < kept.length; i++)
			if (kept[i]! - kept[i - 1]! > wide) [wide, at] = [kept[i]! - kept[i - 1]!, i];
		kept.splice(at, 0, (kept[at]! + kept[at - 1]!) / 2);
	}
	return kept;
}

export type Skin = Omit<NonNullable<Parameters<Mesh['skin']>[3]>, 'rehold' | 'dense'>;
export function trunk(m: Mesh, f: Field, o: Skin, r: Rows = {}, more = 0): void {
	const rings = rows(TRUNK, r).map((y): Ring => {
		const z = 0.004 + 0.014 * soft(1.4, 1.5, y);
		// Above the shoulders cloth ends at the neck instead of standing off like a bowl.
		const most = y > 1.5 ? 0.09 : (y > 1.385 ? 0.27 : 0.166) + more;
		return { at: [0, y, z], hold: spine(y), most };
	});
	m.skin(f, rings, 32, { ...o, rehold });
}
export function arms(m: Mesh, f: Fields, o: Skin, r: Rows = {}, more = 0): void {
	for (const right of [false, true]) {
		const s = right ? 1 : -1;
		const rings = rows(ARM, r).map((y): Ring => {
			const x = y > 1.145 ? 0.18 + (1.435 - y) * 0.0345 : 0.19 + (1.145 - y) * 0.0196;
			const at: V3 = [s * x, y, y > 1.145 ? 0.014 : 0.014 - (1.145 - y) * 0.05];
			return { at, hold: armHold(y, right), most: (y > 1.4 ? 0.1 : 0.078) + more };
		});
		m.skin(right ? f.armR : f.armL, rings, 16, o);
	}
}
export function legs(m: Mesh, f: Fields, o: Skin, r: Rows = {}, more = 0): void {
	for (const right of [false, true]) {
		const s = right ? 1 : -1;
		const rings = rows(LEG, r).map((y): Ring => {
			const at: V3 = [s * 0.091, y, 0.012 * soft(0.3, 0.08, y)];
			return { at, hold: legHold(y, right), most: 0.118 + more };
		});
		m.skin(right ? f.legR : f.legL, rings, 20, o);
	}
}

const FOOT = [
	...[0.088, 0.082, 0.072, 0.055, 0.035, 0.012, -0.012, -0.035, -0.06, -0.085, -0.108],
	...[-0.126, -0.142, -0.156, -0.168, -0.178, -0.186]
];
export function feet(m: Mesh, f: Fields, o: Skin): void {
	for (const right of [false, true]) {
		const s = right ? 1 : -1;
		const rings = FOOT.map((z): Ring => {
			const t = soft(0.0, -0.16, z);
			const at: V3 = [s * (0.092 + 0.006 * t), 0.034 - 0.02 * t, z];
			const front: V3 = [0, 1, 0];
			return { at, along: [0, 0, -1], front, hold: [[right ? B.footR : B.footL, 1]], most: 0.085 };
		});
		m.skin(right ? f.footR : f.footL, rings, 16, o);
	}
}

const FACE = [
	...[1.47, 1.5, 1.525, 1.543, 1.5515, 1.558, 1.565, 1.572, 1.579, 1.585, 1.5905, 1.5955, 1.601],
	...[1.608, 1.6145, 1.6205, 1.626, 1.632, 1.638, 1.645, 1.6515, 1.6575, 1.6635, 1.67, 1.677],
	...[1.685, 1.696, 1.711, 1.728, 1.745, 1.759, 1.769, 1.7755]
];
const skullHold = (y: number): Hold =>
	y < 1.53
		? pair(B.chest, B.neck, soft(1.44, 1.52, y))
		: pair(B.neck, B.head, soft(1.53, 1.585, y));
export function head(m: Mesh, f: Fields, o: Skin): void {
	const rings = FACE.map((y): Ring => {
		const at: V3 = [0, y, 0.014 - 0.014 * soft(1.5, 1.6, y) + 0.014 * soft(1.68, 1.77, y)];
		return { at, hold: skullHold(y), most: 0.2 };
	});
	m.skin(f.head, rings, 48, { ...o, dense: 0.62 });
	for (const s of [-1, 1]) {
		const ear = [1.622, 1.627, 1.634, 1.643, 1.654, 1.665, 1.676, 1.683, 1.687].map((y): Ring => {
			const at: V3 = [s * 0.0725, y, 0.004 + (y - 1.622) * 0.16];
			return { at, hold: [[B.head, 1]], most: 0.03 };
		});
		m.skin(s < 0 ? f.earL : f.earR, ear, 8, { ...o, last: 1 });
	}
}

/** How far each finger is bent at its three joints, the thumb last; and how far they spread. */
export type Grasp = { curl: readonly (readonly [number, number, number])[]; spread: number };
const curl = (a: number, b: number, c: number) => [a, b, c] as const;
export const GRASP = {
	loose: {
		curl: [
			curl(0.25, 0.4, 0.3),
			curl(0.32, 0.5, 0.35),
			curl(0.42, 0.55, 0.4),
			curl(0.5, 0.6, 0.4),
			curl(0.25, 0.3, 0.2)
		],
		spread: 0.05
	},
	hook: {
		curl: [
			curl(0.9, 1.1, 0.6),
			curl(0.95, 1.15, 0.6),
			curl(0.95, 1.15, 0.65),
			curl(0.9, 1.1, 0.6),
			curl(0.2, 0.4, 0.3)
		],
		spread: 0.03
	},
	open: {
		curl: [
			curl(0.05, 0.12, 0.08),
			curl(0.1, 0.15, 0.1),
			curl(0.15, 0.2, 0.12),
			curl(0.18, 0.2, 0.15),
			curl(-0.1, 0.05, 0.05)
		],
		spread: 0.16
	},
	pinch: {
		curl: [
			curl(0.45, 0.75, 0.4),
			curl(0.5, 0.8, 0.45),
			curl(0.55, 0.85, 0.5),
			curl(0.6, 0.85, 0.5),
			curl(0.55, 0.4, 0.2)
		],
		spread: 0.03
	}
} satisfies Record<string, Grasp>;

const PALM = [0.788, 0.798, 0.813, 0.833, 0.853, 0.872, 0.889, 0.91, 0.938];
export function hands(m: Mesh, f: Fields, o: Skin, holds: readonly [Grasp, Grasp], thin = 1): void {
	([false, true] as const).forEach((right, k) => {
		const s = right ? 1 : -1;
		const bone = right ? B.handR : B.handL;
		const rings = PALM.map(
			(y): Ring => ({ at: [s * 0.195, y, 0], hold: armHold(y, right), most: 0.07 })
		);
		m.skin(right ? f.handR : f.handL, rings, 16, o);
		holds[k]!.curl.forEach((bend, i) =>
			finger(m, s, bone, i, bend, holds[k]!.spread, o.paint, thin)
		);
	});
}

/** Knuckle, lengths of the three bones, thickness. */
const FINGERS = [
	[-0.196, 0.822, -0.0305, 0.043, 0.026, 0.021, 0.0092],
	[-0.198, 0.818, -0.01, 0.047, 0.03, 0.022, 0.0095],
	[-0.197, 0.82, 0.0105, 0.043, 0.028, 0.021, 0.009],
	[-0.194, 0.826, 0.029, 0.034, 0.02, 0.018, 0.0078]
] as const;
function finger(
	m: Mesh,
	s: number,
	bone: number,
	i: number,
	bend: readonly [number, number, number],
	spread: number,
	paint: number,
	thin: number
): void {
	const thumb = i > 3;
	const [x, y, z, a, b, c, r] = thumb
		? ([-0.186, 0.868, -0.026, 0.04, 0.032, 0.024, 0.0108] as const)
		: FINGERS[i]!;
	const path: V3[] = [];
	const thick: number[] = [];
	let at: [number, number, number] = [s * -x, y, z];
	let turn = -0.12;
	const lay = (i - 1.4) * -spread;
	const t = r * thin;
	const step = (long: number, fat: number) => {
		// Fingers bend towards the palm, which looks inwards; the thumb crosses before it.
		const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
		const way: V3 = thumb
			? [s * -(0.28 + 0.6 * sin), -0.7 * cos - 0.3, -0.52 * cos]
			: [s * -sin, -cos * Math.cos(lay), Math.sin(lay)];
		const l = Math.hypot(...way);
		at = [at[0] + (way[0] / l) * long, at[1] + (way[1] / l) * long, at[2] + (way[2] / l) * long];
		path.push(at);
		thick.push(fat);
	};
	path.push(at);
	thick.push(t * 1.05);
	turn += bend[0];
	step(a * 0.5, t * 0.97);
	step(a * 0.5, t * 1.04);
	turn += bend[1];
	step(b * 0.5, t * 0.93);
	step(b * 0.5, t * 0.97);
	turn += bend[2];
	step(c * 0.55, t * 0.88);
	step(c * 0.3, t * 0.74);
	step(c * 0.12, t * 0.42);
	step(c * 0.03, t * 0.04);
	const hold: Hold = [[bone, 1]];
	const back = m.turned(thumb ? [s * 0.6, 0, -0.8] : [s, 0, 0], hold);
	const crease = (i: number, n: V3) =>
		i < 5 ? 0 : soft(0.35, 0.85, n[0] * back[0] + n[1] * back[1] + n[2] * back[2]);
	m.tube(path, thick, { hold, paint, crease });
}
