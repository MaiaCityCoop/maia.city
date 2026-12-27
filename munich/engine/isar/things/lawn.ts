// What people bring to the river for an afternoon and lie on, eat from or trip over: blankets with
// everything on them, towels, bags, crates, parasols, and what is left when they have gone.
import { coat, type Coat, Form, type V3 } from './form';

const OWN = coat(0xffffff, 0.92, 1);
const PALE = coat(0xded8c8, 0.95);
const GLASS = coat(0x3a2412, 0.12);
const GREEN = coat(0x1f3a1c, 0.12);
const CARD = coat(0xb08d5e, 0.95);
const DARK = coat(0x20242b, 0.85);
const WHITE = coat(0xe4e2da, 0.75);

/** Smooth hills, the same for the same number. */
const wave = (u: number, v: number, seed: number) =>
	Math.sin(u * 7.1 + seed) * Math.sin(v * 6.3 + seed * 2.3) * 0.5 +
	Math.sin(u * 13.7 - v * 9.1 + seed * 1.7) * 0.32 +
	Math.sin(v * 21.3 + u * 4.7 + seed * 0.6) * 0.18;

/** Cloth spread on grass by hand: its folds stand up, its rim is nowhere straight. */
function cloth(
	f: Form,
	w: number,
	d: number,
	seed: number,
	near: boolean,
	weave: (u: number, v: number) => Coat
) {
	const [n, m] = near ? [Math.round(w * 9), Math.round(d * 9)] : [2, 2];
	f.skin(
		n,
		m,
		(u, v) => {
			const [x, z] = [(u - 0.5) * w, (v - 0.5) * d];
			const rim = Math.min(u, 1 - u, v, 1 - v);
			const fold = wave(u, v, seed);
			return [
				x + 0.05 * Math.sin(v * 8 + seed * 3) * (1 - rim * 2),
				0.022 + 0.028 * Math.max(fold, 0) + (rim < 0.02 ? -0.02 : 0),
				z + 0.05 * Math.sin(u * 9 + seed * 5) * (1 - rim * 2)
			];
		},
		weave
	);
}

const checked = (u: number, v: number): Coat => {
	const [a, b] = [Math.floor(u * 12) % 3 === 0, Math.floor(v * 15) % 3 === 0];
	return a && b ? DARK : a || b ? OWN : PALE;
};
const striped = (_: number, v: number): Coat => (Math.floor(v * 14) % 2 ? OWN : PALE);
const plain = (u: number, v: number): Coat => (Math.min(u, 1 - u, v, 1 - v) < 0.06 ? PALE : OWN);

function bottle(f: Form, [x, y, z]: V3, how: Coat, lying: number | null, near: boolean): void {
	const shape = () =>
		f.turned(
			[
				[0.033, 0],
				[0.034, 0.13],
				[0.026, 0.165],
				[0.013, 0.2],
				[0.013, 0.24],
				[0, 0.242]
			],
			how,
			near ? 8 : 4
		);
	if (lying === null) f.put([x, y, z], 0, shape);
	else f.put([x, y + 0.033, z], lying, shape, Math.PI / 2);
}

function shoes(f: Form, [x, y, z]: V3, turn: number, how: Coat): void {
	for (const [dx, dz, way] of [
		[0, 0, 0],
		[0.13, 0.06, 0.4]
	] as const)
		f.put([x + dx, y, z + dz], turn + way, () => {
			f.box([0, 0, 0], [0.09, 0.03, 0.26], WHITE, 'd');
			f.box([0, 0.03, -0.05], [0.085, 0.05, 0.14], how, 'd');
			f.box([0, 0.03, 0.06], [0.08, 0.03, 0.1], how, 'd');
		});
}

/** A cloth bag that leans on what is in it: square below, soft above, `w` wide, `h` high. */
function sack(
	f: Form,
	[x, y, z]: V3,
	w: number,
	h: number,
	turn: number,
	how: Coat,
	near: boolean
): void {
	f.put([x, y, z], turn, () => {
		f.skin(
			near ? 14 : 6,
			near ? 7 : 3,
			(u, v) => {
				const a = u * Math.PI * 2;
				// A square with round corners, which the mouth of the bag gathers to a slit.
				const [c, s] = [Math.cos(a), Math.sin(a)];
				const square = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.75;
				const full = v > 0.99 ? 0 : 1 + 0.1 * Math.sin(v * 2.6) + 0.06 * wave(u * 3, v * 3, w * 31);
				const flat = 0.3 * (1 - v * v * 0.8);
				const sag = 0.05 * h * wave(u * 2, 0.4, w * 17) * v;
				return [
					c * square * full * w * 0.46,
					v * h * 0.86 + sag,
					-s * square * full * w * flat + 0.12 * v * w
				];
			},
			() => how
		);
		if (near)
			f.tube(
				[
					[-w * 0.24, h * 0.78, 0.2 * w],
					[-w * 0.2, h * 1.02, 0.24 * w],
					[-w * 0.02, h * 1.12, 0.34 * w],
					[w * 0.17, h * 1, 0.38 * w],
					[w * 0.24, h * 0.74, 0.3 * w]
				],
				0.011,
				DARK,
				4
			);
	});
}

function pizza(f: Form, at: V3, turn: number, open: boolean): void {
	f.put(at, turn, () => {
		f.box([0, 0, 0], [0.33, 0.035, 0.33], CARD, 'd');
		if (!open) return;
		f.put([0, 0.035, -0.165], 0, () => f.box([0, 0, -0.16], [0.33, 0.012, 0.32], CARD), 1.9);
		f.turned(
			[
				[0.145, 0.036],
				[0.14, 0.045],
				[0, 0.043]
			],
			coat(0xb8642c, 0.6),
			12
		);
	});
}

/** For two in the evening: checked wool, a bag, three bottles, shoes beside it. */
export function blanket(near: boolean): Form {
	const f = new Form();
	cloth(f, 1.5, 2.0, 1.3, near, checked);
	sack(f, [-0.5, 0.03, -0.72], 0.4, 0.36, 0.5, coat(0x2c3b4a, 0.9), near);
	bottle(f, [0.45, 0.03, -0.5], GLASS, null, near);
	bottle(f, [0.54, 0.03, -0.36], GLASS, null, near);
	if (near) {
		bottle(f, [0.92, 0.0, 0.1], GREEN, 0.8, near);
		pizza(f, [0.32, 0.03, -0.78], 0.3, true);
		shoes(f, [-1.0, 0.0, 0.3], 0.4, coat(0x7d2e2a, 0.8));
		shoes(f, [-0.95, 0.0, 0.85], -0.7, coat(0x32363d, 0.8));
	}
	return f;
}

/** For a round of friends: a wide cloth with cushions, a crate, bowls and a loudspeaker. */
export function party(near: boolean): Form {
	const f = new Form();
	cloth(f, 2.3, 2.1, 4.1, near, plain);
	const crate = coat(0xc23a22, 0.6);
	f.put([0.12, 0.03, -0.42], 0.3, () => {
		for (const [x, z, w, d] of [
			[0, -0.14, 0.4, 0.02],
			[0, 0.14, 0.4, 0.02],
			[-0.19, 0, 0.02, 0.28],
			[0.19, 0, 0.02, 0.28]
		] as const)
			f.box([x, 0, z], [w, 0.26, d], crate, 'd');
		f.box([0, 0, 0], [0.38, 0.02, 0.28], crate, 'd');
		if (near)
			for (let i = 0; i < 6; i++)
				bottle(f, [-0.12 + (i % 3) * 0.12, 0.02, i < 3 ? -0.06 : 0.06], GLASS, null, true);
	});
	sack(f, [-0.95, 0.03, -0.75], 0.46, 0.42, -0.4, coat(0x5a5f34, 0.9), near);
	sack(f, [-0.95, 0.03, 0.85], 0.34, 0.3, 0.9, coat(0x8c3d3a, 0.9), near);
	if (near) {
		f.put([0.1, 0.03, 0.15], 0, () => {
			f.turned(
				[
					[0.05, 0],
					[0.12, 0.06],
					[0.115, 0.065],
					[0, 0.03]
				],
				WHITE,
				12
			);
			f.turned(
				[
					[0.1, 0.05],
					[0.06, 0.085],
					[0, 0.09]
				],
				coat(0x5d7a2a, 0.7),
				9
			);
		});
		f.box([0.42, 0.03, 0.3], [0.16, 0.09, 0.07], DARK, 'd');
		pizza(f, [-0.3, 0.03, 0.2], -0.4, false);
		bottle(f, [-0.05, 0.03, 0.5], GREEN, null, true);
		bottle(f, [0.3, 0.03, 0.62], GLASS, 1.9, true);
		shoes(f, [1.35, 0, 0.4], 1.2, coat(0xc9c4b8, 0.8));
		shoes(f, [-1.45, 0, 0.2], 2.6, coat(0x1f2a44, 0.8));
	}
	return f;
}

/** One towel and what lies beside it: a rolled shirt, a book, a flask. */
export function towel(near: boolean): Form {
	const f = new Form();
	cloth(f, 0.85, 1.85, 2.2, near, striped);
	sack(f, [0.62, 0, -0.7], 0.34, 0.34, 1.1, coat(0xc7b48e, 0.95), near);
	if (!near) return f;
	f.box([-0.6, 0.01, -0.3], [0.13, 0.03, 0.19], coat(0x7a1f2b, 0.7), 'd');
	f.turned(
		[
			[0.035, 0],
			[0.036, 0.19],
			[0.02, 0.21],
			[0.02, 0.235],
			[0, 0.236]
		],
		coat(0x3f7f86, 0.35),
		9
	);
	shoes(f, [0.6, 0, 0.1], 0.2, coat(0x101214, 0.8));
	return f;
}

/** A bag somebody has put down, in the thing's own colour. */
export function bag(near: boolean): Form {
	const f = new Form();
	sack(f, [0, 0, 0], 0.42, 0.44, 0, coat(0xffffff, 0.88, 1), near);
	return f;
}

/** What the evening leaves beside a full bin: boxes, bottles for whoever collects them, a cup. */
export function left(near: boolean): Form {
	const f = new Form();
	pizza(f, [0, 0, 0], 0.2, false);
	pizza(f, [0.03, 0.035, 0.02], 0.7, false);
	const n = near ? 7 : 3;
	for (let i = 0; i < n; i++)
		bottle(
			f,
			[0.32 + 0.09 * (i % 3), 0, -0.12 + 0.09 * Math.floor(i / 3)],
			i % 3 ? GLASS : GREEN,
			null,
			near
		);
	if (near)
		f.turned(
			[
				[0.03, 0],
				[0.042, 0.11],
				[0.038, 0.112],
				[0.028, 0.01]
			],
			WHITE,
			9
		);
	return f;
}

/** A parasol stuck into the gravel, two metres high; its cloth takes the thing's colour. */
export function parasol(near: boolean): Form {
	const f = new Form().tube(
		[
			[0, -0.1, 0],
			[0.12, 1.95, 0]
		],
		0.014,
		WHITE,
		near ? 6 : 3
	);
	const n = 8;
	f.put([0.12, 1.95, 0], 0, () =>
		f.skin(
			n,
			near ? 4 : 1,
			(u, v) => {
				const a = u * Math.PI * 2;
				const sag = 1 - 0.05 * Math.abs(Math.sin(a * 4)) * v;
				return [
					Math.cos(a) * v * 0.95 * sag,
					0.02 - 0.42 * Math.max(v, 0) ** 1.6,
					Math.sin(a) * v * 0.95 * sag
				];
			},
			(u) => (Math.floor(u * n) % 2 ? OWN : PALE),
			true
		)
	);
	return f;
}
