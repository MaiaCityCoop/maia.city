// Hands that hold something: a steering wheel, or the grips of a motorcycle. Four fingers go over
// the far side and come back underneath, the thumb lies on the near side, a cuff ends the sleeve.
import { type P3, Shape, type Stuff } from '../../traffic/models/shape';

/** A place on what is held, with its three ways: out to the back of the hand, along, and away. */
type Grip = { at: P3; out: P3; along: P3; away: P3 };

const go = ({ at, out, along, away }: Grip, o: number, a: number, w: number): P3 => [
	at[0] + out[0] * o + along[0] * a + away[0] * w,
	at[1] + out[1] * o + along[1] * a + away[1] * w,
	at[2] + out[2] * o + along[2] * a + away[2] * w
];
const ball = (s: Shape, at: P3, r: number, sides = 8): void => {
	s.egg(at, [r, r, r], sides, 5);
};

/** A smooth curve through four places, between the middle two. */
const bow = (a: number, b: number, c: number, d: number, t: number) =>
	b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/**
 * A finger: one round skin along a bent path, thicker at its joints and closed by a round tip.
 * `side` stands across the plane it bends in.
 */
function finger(s: Shape, path: P3[], thick: number[], side: P3): void {
	const [last, sides, parts] = [path.length - 1, 9, 5];
	const spot = (i: number, t: number): P3 =>
		[0, 1, 2].map((k) => {
			const p = (j: number) => path[Math.min(Math.max(j, 0), last)]![k]!;
			return bow(p(i - 1), p(i), p(i + 1), p(i + 2), t);
		}) as P3;
	const rings: P3[][] = [];
	const ring = (at: P3, way: P3, r: number) => {
		const l = Math.hypot(...way) || 1;
		const [x, y, z] = [way[0] / l, way[1] / l, way[2] / l];
		const up: P3 = [
			side[1] * z - side[2] * y,
			side[2] * x - side[0] * z,
			side[0] * y - side[1] * x
		];
		rings.push(
			Array.from({ length: sides + 1 }, (_, i): P3 => {
				const u = ((i % sides) / sides) * Math.PI * 2;
				const [c, h] = [Math.cos(u) * r, Math.sin(u) * r];
				return [0, 1, 2].map((k) => at[k]! + side[k]! * c + up[k]! * h) as P3;
			})
		);
	};
	const way = (i: number, t: number): P3 => {
		const [a, b] = [spot(i, Math.max(t - 0.05, 0)), spot(i, Math.min(t + 0.05, 1))];
		return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
	};
	for (let i = 0; i < last; i++)
		for (let k = 0; k < parts; k++) {
			const t = k / parts;
			const r = thick[i]! + (thick[i + 1]! - thick[i]!) * t;
			// Between two joints a finger is a little slimmer.
			ring(spot(i, t), way(i, t), r * (1 - 0.07 * Math.sin(Math.PI * t)));
		}
	const [end, on, r] = [path[last]!, way(last - 1, 1), thick[last]!];
	const l = Math.hypot(...on) || 1;
	for (const a of [0, 0.5, 1, 1.35, 1.57]) {
		const [out, wide] = [Math.sin(a) * r * 0.9, Math.max(Math.cos(a) * r, 1e-5)];
		ring([0, 1, 2].map((k) => end[k]! + (on[k]! / l) * out) as P3, on, wide);
	}
	s.grid(rings);
}

/** `along` points to the thumb's side; `thick` is how much a glove adds. */
export function gripping(s: Shape, g: Grip, elbow: P3, skin: Stuff, thick = 0): void {
	const r = 0.0088 + thick;
	s.of(skin);
	for (let i = 0; i < 4; i++) {
		const a = 0.03 - i * 0.0192;
		// The middle finger is the longest, the little one the shortest.
		const long = [0.94, 1, 0.96, 0.8][i]!;
		const path = [
			go(g, 0.036, a, 0.006),
			go(g, 0.03 * long, a, 0.032),
			go(g, 0.004, a, 0.04 * long),
			go(g, -0.02 * long, a, 0.026)
		];
		finger(s, path, [r * 1.16, r * 1.04, r * 0.98, r * 0.86], g.along);
		ball(s, path[0]!, r * 1.14);
	}
	// The back of the hand, broad at the knuckles and narrow at the wrist.
	const back = [
		[0.036, 0.034, -0.03],
		[0.041, 0.018, -0.032],
		[0.043, 0.0, -0.032],
		[0.041, -0.018, -0.031],
		[0.035, -0.034, -0.029]
	] as const;
	const rows = [0.012, -0.012, -0.036, -0.06].map((w, k) =>
		[...back, ...back.slice().reverse()].map(([o, a], i): P3 => {
			const under = i >= back.length;
			const narrow = 1 - k * 0.12;
			return go(g, (under ? o - 0.03 - thick : o + thick) - k * 0.004, a * narrow * 1.12, w);
		})
	);
	s.grid(rows.map((row) => [...row, row[0]!]));
	// The thumb lies along the rim, on the side one sees.
	const thumb = [
		go(g, 0.024, 0.014, -0.044),
		go(g, 0.013, 0.037, -0.032),
		go(g, 0.004, 0.056, -0.027),
		go(g, 0.0, 0.078, -0.02)
	];
	const wide = [0.0165, 0.0135, 0.0116, 0.0098].map((v) => v + thick);
	finger(s, thumb, wide, g.out);
	const wrist = go(g, 0.008, 0, -0.082);
	s.egg(go(g, 0.014, 0, -0.06), [0.026 + thick, 0.028 + thick, 0.026 + thick], 10, 6);
	s.bar(go(g, 0.014, 0, -0.055), wrist, 0.027 + thick, 0.0255 + thick, 10);
	const on = (t: number): P3 => [0, 1, 2].map((k) => wrist[k]! + (elbow[k]! - wrist[k]!) * t) as P3;
	s.bar(wrist, on(0.12), 0.0255 + thick, 0.028 + thick, 10);
	s.of('shirt')
		.bar(on(0.06), on(0.13), 0.036, 0.037, 12)
		.bar(on(0.13), on(0.55), 0.036, 0.045, 12)
		.bar(on(0.55), elbow, 0.045, 0.054, 12, true);
}

/** Forearms and hands at ten to two; they turn with the wheel for the small corrections. */
export function handsShape(big: boolean): Shape {
	const s = new Shape();
	const r = big ? 0.23 : 0.182;
	for (const x of [-1, 1]) {
		const a = 0.42;
		const out: P3 = [x * Math.cos(a), Math.sin(a), 0];
		gripping(
			s,
			{
				at: [out[0] * r, out[1] * r, 0],
				out,
				along: [-x * Math.sin(a), Math.cos(a), 0],
				away: [0, 0, 1]
			},
			[x * (r + 0.13), -0.2, -0.4],
			'skin'
		);
	}
	return s;
}

/**
 * The open right hand a drone leaves from: palm up, fingers ahead, its middle at the origin. The
 * arm comes up to it from beside the body.
 */
export function palmShape(): Shape {
	const s = new Shape();
	s.of('skin').egg([0, -0.013, 0], [0.043, 0.014, 0.052], 16, 8, 1.9);
	// The two pads of the palm, at the thumb and at the little finger.
	s.egg([-0.022, -0.007, -0.018], [0.02, 0.013, 0.032], 10, 6, 1.2);
	s.egg([0.024, -0.008, -0.014], [0.017, 0.011, 0.032], 10, 6, 1.2);
	const long = [0.072, 0.08, 0.074, 0.058];
	for (let i = 0; i < 4; i++) {
		const x = -0.0305 + i * 0.0203;
		const l = long[i]!;
		const splay = (i - 1.5) * 0.004;
		const path: P3[] = [
			[x, -0.011, 0.044],
			[x + splay, -0.006, 0.044 + l * 0.52],
			[x + splay * 1.7, 0.004, 0.044 + l * 0.8],
			[x + splay * 2, 0.014, 0.044 + l]
		];
		finger(s, path, [0.0106, 0.0099, 0.0092, 0.0083], [1, 0, 0]);
	}
	const thumb: P3[] = [
		[-0.024, -0.012, -0.03],
		[-0.05, -0.006, -0.002],
		[-0.063, 0.001, 0.02],
		[-0.071, 0.009, 0.045]
	];
	finger(s, thumb, [0.0175, 0.0135, 0.0117, 0.0096], [0, 1, 0]);
	const [wrist, elbow]: P3[] = [
		[-0.004, -0.022, -0.075],
		[-0.17, -0.27, -0.36]
	];
	const on = (t: number): P3 =>
		[0, 1, 2].map((k) => wrist![k]! + (elbow![k]! - wrist![k]!) * t) as P3;
	s.bar([0, -0.015, -0.035], wrist!, 0.031, 0.0265, 10);
	ball(s, wrist!, 0.0265, 10);
	s.bar(wrist!, on(0.2), 0.0265, 0.03, 10);
	s.of('shirt')
		.bar(on(0.12), on(0.19), 0.038, 0.039, 12)
		.bar(on(0.19), on(0.6), 0.038, 0.047, 12)
		.bar(on(0.6), elbow!, 0.047, 0.055, 12, true);
	return s;
}
