// Dresses a body and grows it in the pose it will mostly hold: surfers in neoprene, watchers in
// hoodies, shirts, jeans and shorts. Cloth is a thicker field with folds where a limb bends.
import { board, type Cut } from './board';
import type { Field } from './field';
import { type Grown, type Hold, Mesh, shoulder, soft, THING } from './grow';
import { beanie, cap, glasses, hair, type Hair } from './hair';
import { PAINT } from './paint';
import {
	arms,
	feet,
	type Fields,
	fieldsOf,
	type Grasp,
	GRASP,
	hands,
	head,
	legs,
	trunk
} from './parts';
import { B, newBones, type Pose, solve, type V3 } from './skeleton';

export type Top = {
	/** Metres of air and cloth over the skin; how low the hem and the sleeves reach. */
	thick: number;
	hem: number;
	sleeve: number;
	hood?: boolean;
	/** How deep it folds. */
	folds: number;
};
export const TOPS = {
	hoodie: { thick: 0.01, hem: 0.885, sleeve: 0.915, hood: true, folds: 1 },
	tee: { thick: 0.005, hem: 0.86, sleeve: 1.24, folds: 0.7 },
	coat: { thick: 0.016, hem: 0.74, sleeve: 0.905, folds: 0.9 },
	puffer: { thick: 0.028, hem: 0.88, sleeve: 0.91, hood: true, folds: 0.35 }
} satisfies Record<string, Top>;

export type Who = {
	woman?: boolean;
	girth?: number;
	pose: Pose;
	holds?: readonly [Grasp, Grasp];
	/** Without a top one wears neoprene. */
	top?: Top;
	shorts?: boolean;
	hair?: Hair;
	cap?: 'front' | 'back' | 'beanie';
	glasses?: 'eyes' | 'up';
	board?: Cut;
	phone?: boolean;
	/** Whoever sits has the hem in the lap. */
	sits?: boolean;
	seed: number;
};

export function grow(who: Who): Grown {
	const bones = solve(who.pose, newBones());
	const frame = { woman: !!who.woman, girth: who.girth ?? 1 };
	const skin = fieldsOf(frame, bones);
	const m = new Mesh(bones, skin.shade);
	head(m, skin, { paint: PAINT.head });
	if (who.top) casual(m, who, who.top, skin, frame);
	else {
		trunk(m, skin.trunk, { paint: PAINT.suit, crease: creased(who.pose) });
		arms(m, skin, { paint: PAINT.suit, crease: creased(who.pose) });
		legs(m, skin, { paint: PAINT.suit, crease: creased(who.pose) });
		feet(m, skin, { paint: PAINT.foot });
	}
	hands(m, skin, { paint: PAINT.hand }, who.holds ?? [GRASP.loose, GRASP.loose]);
	if (who.hair) hair(m, who.cap ? { ...who.hair, under: 0.12 } : who.hair, who.seed);
	if (who.cap === 'beanie') beanie(m);
	else if (who.cap) cap(m, who.cap === 'back');
	if (who.glasses) glasses(m, who.glasses === 'up');
	if (who.board) board(m, who.board);
	if (who.phone) phone(m);
	return m.done();
}

/** Where neoprene is pressed into small wrinkles: inside a bent joint, and at the waist. */
const creased = (pose: Pose) => {
	const bent = Math.abs(pose[4]!) + Math.abs(pose[6]!) + Math.abs(pose[7]!);
	return (r: V3): number => {
		const x = Math.abs(r[0]);
		if (r[1] > 1.0 && x > 0.14) return bump(r[1] - 1.145, 0.07) * soft(0.03, -0.03, r[2]);
		if (r[1] < 0.8) return bump(r[1] - 0.49, 0.07) * soft(-0.02, 0.03, r[2]);
		return Math.min(0.25 + bent, 1) * bump(r[1] - 1.08, 0.12) + 0.5 * bump(r[1] - 0.9, 0.05);
	};
};
const bump = (v: number, wide: number) => Math.exp(-((v / wide) ** 2));

const hash = (n: number) => {
	const v = Math.sin(n * 91.7) * 43758.5453;
	return v - Math.floor(v);
};
/** Folds of loose cloth: slanting ridges that gather at elbows, wrists, hem and armpits. */
export function folds(deep: number, seed: number): (rest: V3) => number {
	const [a, b, c] = [hash(seed) * 6, hash(seed + 1) * 6, hash(seed + 2) * 6];
	return ([x, y, z]) => {
		const side = Math.abs(x) > 0.15 && y > 1;
		// Around the limb or the trunk. Where sleeve and trunk meet both must lie alike: no folds.
		const middle = side ? 0.19 : y < 0.84 ? 0.09 : 0;
		const angle = Math.atan2(Math.abs(x) - middle, -z);
		const calm = 1 - shoulder([x, y, z]);
		const s = x > 0 ? 1 : -1;
		const lines = (steep: number, close: number, at: number) => {
			const v = Math.sin(y * close + Math.sin(angle * s + at) * steep + at * 3);
			return v > 0 ? v * v : 0.35 * v;
		};
		if (side) {
			const gather = bump(y - 1.12, 0.1) + 0.9 * bump(y - 0.95, 0.05) + 0.5 * bump(y - 1.33, 0.07);
			return calm * deep * (0.0075 * gather * lines(1.6, 70, a) + 0.003 * lines(1.2, 38, b));
		}
		if (y < 0.84) {
			const gather = bump(y - 0.52, 0.12) + 0.8 * bump(y - 0.14, 0.09) + 0.35;
			return deep * 0.007 * gather * lines(1.5, 52, c + s);
		}
		const waist = bump(y - 0.96, 0.08) + 0.35 * bump(y - 1.2, 0.14) + 0.25;
		return (
			calm *
			deep *
			(0.009 * waist * lines(2.2, 46, a) + 0.004 * Math.sin(x * 34 + y * 21 + z * 30 + b))
		);
	};
}

/** A hood that lies on the back: a roll around the neck, thick behind, and the bag below it. */
function hood(m: Mesh, thick: number): void {
	const hold: Hold = [
		[B.chest, 0.8],
		[B.neck, 0.2]
	];
	const roll: V3[] = [];
	const radii: number[] = [];
	const n = 16;
	for (let i = 0; i <= n; i++) {
		const a = ((i / n) * 2 - 1) * (Math.PI - 0.22);
		// 0 is the back; the ends meet low on the breast bone.
		const front = (1 - Math.cos(a)) / 2;
		const [wide, deep] = [0.092 + 0.012 * Math.sin(a * 3), 0.098 - 0.012 * front];
		roll.push([
			wide * Math.sin(a) * (1 - 0.25 * front ** 3),
			1.525 - 0.012 * Math.sin(a) ** 2 - 0.075 * front ** 2,
			0.012 + deep * Math.cos(a) * (1 - 0.08 * front)
		]);
		radii.push(0.012 + thick + 0.009 * (1 - front) ** 1.6 + 0.0035 * Math.sin(a * 7 + 1));
	}
	m.tube(roll, radii, { hold, paint: PAINT.top, sides: 12, mark: 50 });
	// The bag hangs from the roll and lies flat on the back.
	const bag = Array.from({ length: 11 }, (_, i): V3 => {
		const t = i / 10;
		return [
			0.007 * Math.sin(t * 5),
			1.538 - 0.2 * t,
			0.086 + 0.034 * Math.sin(2.5 * t) + 0.002 * Math.sin(t * 9)
		];
	});
	const full = bag.map(
		(_, i) =>
			0.004 + 0.021 * Math.sin(Math.PI * (0.06 + 0.092 * i)) ** 0.7 + 0.0015 * Math.sin(i * 1.7)
	);
	m.tube(bag, full, { hold, paint: PAINT.top, sides: 16, mark: 50, flat: 4.4 });
}

function casual(
	m: Mesh,
	who: Who,
	top: Top,
	skin: Fields,
	frame: { woman: boolean; girth: number }
) {
	const bones = m.bones;
	const cloth = fieldsOf(frame, bones, top.thick, 0.02);
	const loose = { paint: PAINT.top, push: folds(top.folds, who.seed) };
	trunk(m, cloth.trunk, loose, { from: who.sits ? 0.945 : top.hem }, 0.05);
	arms(m, cloth, loose, { from: top.sleeve }, 0.04);
	if (top.sleeve > 1) arms(m, skin, { paint: PAINT.bare }, { to: top.sleeve + 0.04 });
	const wide = who.shorts ? 0.012 : 0.004;
	const below = fieldsOf(frame, bones, wide, 0.018);
	const fold = folds(0.75, who.seed + 5);
	// Trousers hang straight from the knee and break over the shoe; shorts are cut wide.
	const cut = (y: number) =>
		who.shorts
			? 0.02 * soft(0.8, 0.56, y)
			: 0.006 * soft(0.8, 0.6, y) + 0.019 * soft(0.44, 0.16, y) + 0.008 * soft(0.12, 0.05, y);
	const denim = { paint: PAINT.bottom, push: (r: V3) => fold(r) + cut(r[1]) };
	trunk(
		m,
		below.trunk,
		{ paint: PAINT.bottom },
		{ to: (who.sits ? 0.945 : top.hem) + 0.045 },
		0.03
	);
	legs(m, below, denim, who.shorts ? { from: 0.53 } : { from: 0.03 }, 0.045);
	if (who.shorts) legs(m, skin, { paint: PAINT.bare }, { to: 0.6 });
	const shoe = fieldsOf(frame, bones, 0.007, 0.014);
	feet(m, shoe, { paint: PAINT.shoe });
	if (top.hood) {
		hood(m, top.thick * 0.6);
		strings(m, cloth.trunk);
	}
}

/** Two cords out of the hood that lie on the chest. */
function strings(m: Mesh, cloth: Field): void {
	for (const s of [-1, 1]) {
		const path = Array.from({ length: 6 }, (_, i): V3 => {
			const t = i / 5;
			const [x, y] = [s * (0.03 + 0.012 * t), 1.45 - 0.17 * t];
			const now = m.carried([x, y, 0], [[B.chest, 1]]);
			const way = m.turned([0, 0, -1], [[B.chest, 1]]);
			let far = 0.05;
			while (
				far < 0.25 &&
				cloth.at(now[0] + way[0] * far, now[1] + way[1] * far, now[2] + way[2] * far) < 0
			)
				far += 0.004;
			return [x, y, -far - 0.003];
		});
		m.tube(path, [0.0028], { hold: [[B.chest, 1]], paint: PAINT.cord, sides: 4, last: 0 });
	}
}

/** A phone in its own frame: upright, its picture to the south, towards whoever holds it. */
function phone(m: Mesh): void {
	const [w, h, d] = [0.036, 0.075, 0.004];
	const at = (x: number, y: number, z: number): V3 => [x * w, y * h, z * d];
	const faces: [V3[], number][] = [
		[[at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1)], 1],
		[[at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1)], 0],
		[[at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1)], 0],
		[[at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1)], 0],
		[[at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1)], 0]
	];
	for (const [edge, screen] of faces) m.sheet(edge, THING, PAINT.phone, 2, screen * 100);
}
