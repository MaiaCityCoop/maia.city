// What the city puts along the river and what stays there all year: benches, bins, lamps, railings,
// dressed stone for steps, life rings, signs and posts.
import { coat, type Coat, Form, hoop, type V3 } from './form';

const STEEL = coat(0x4d5450, 0.5);
export const IRON = coat(0x23282a, 0.55);
export const ZINC = coat(0x8c9190, 0.45);
const WOOD = coat(0x8a6f4e, 0.85);
const WORN = coat(0x9b8a70, 0.9);
const STONE = coat(0xb3aa95, 0.92, 0.6);
const CONCRETE = coat(0x9a978d, 0.92);
const COPING = coat(0xb0ada2, 0.9);
const RED = coat(0xb5231c, 0.6);
const WHITE = coat(0xd8d6cd, 0.7);
export const RUBBER = coat(0x17181a, 0.9);

/** Two cast feet, five slats to sit on and three to lean against; it looks to +z. */
export function bench(near: boolean): Form {
	const f = new Form();
	const slat = (z: number, y: number, tip: number, w: Coat) =>
		f.put([0, y, z], 0, () => f.box([0, -0.02, 0], [1.8, 0.04, 0.085], w, near ? '' : 'd'), tip);
	for (let i = 0; i < 5; i++)
		slat(0.24 - i * 0.105, 0.44 + 0.012 * (i - 1), 0.03, i % 2 ? WOOD : WORN);
	for (let i = 0; i < 3; i++) slat(-0.25 - i * 0.045, 0.6 + i * 0.125, 1.3, i % 2 ? WORN : WOOD);
	for (const x of [-0.66, 0.66]) {
		if (!near) {
			f.box([x, 0, 0], [0.06, 0.43, 0.42], IRON, 'ud');
			continue;
		}
		const bar = (points: V3[]) => f.tube(points, 0.022, IRON, 5);
		bar([
			[x, 0, 0.27],
			[x, 0.2, 0.22],
			[x, 0.41, 0.24],
			[x, 0.42, -0.2],
			[x, 0.62, -0.28],
			[x, 0.9, -0.38]
		]);
		bar([
			[x, 0.42, -0.18],
			[x, 0.2, -0.24],
			[x, 0, -0.33]
		]);
		f.box([x, 0, -0.03], [0.05, 0.03, 0.7], IRON, 'd');
	}
	return f;
}

/** A steel drum with a hood, as they hang along the paths; the bag inside shows at the rim. */
export function bin(near: boolean): Form {
	const n = near ? 14 : 7;
	const f = new Form().turned(
		[
			[0.2, 0.16],
			[0.215, 0.18],
			[0.215, 0.82],
			[0.235, 0.83],
			[0.235, 0.87],
			[0.2, 0.87],
			[0.19, 0.7]
		],
		coat(0x47524a, 0.55),
		n
	);
	f.turned(
		[
			[0.19, 0.72],
			[0, 0.72]
		],
		coat(0x0c0d0d, 0.9),
		n
	);
	f.box([0, 0, -0.27], [0.07, 1.12, 0.05], ZINC, 'd');
	if (near) {
		f.turned(
			[
				[0.222, 0.8],
				[0.226, 0.74],
				[0.219, 0.66]
			],
			coat(0xa9b2b5, 0.35),
			n
		);
		f.quad(
			[-0.07, 0.42, 0.217],
			[0.07, 0.42, 0.217],
			[0.07, 0.58, 0.217],
			[-0.07, 0.58, 0.217],
			WHITE
		);
	}
	return f;
}

/** The big grey tub on wheels the city sets out for a summer's worth of pizza boxes. */
export function tub(near: boolean): Form {
	const grey = coat(0x4a5054, 0.55);
	const f = new Form();
	const hull = (u: number, v: number): V3 => {
		const a = u * Math.PI * 2;
		const [w, d] = [0.62 + 0.06 * v, 0.46 + 0.08 * v];
		const q = (t: number) => Math.sign(t) * Math.abs(t) ** 0.35;
		return [q(Math.cos(a)) * w, 0.14 + v * 0.96, -q(Math.sin(a)) * d];
	};
	f.skin(near ? 24 : 8, near ? 3 : 1, hull, () => grey);
	f.box([0, 1.1, 0], [1.42, 0.07, 1.16], grey, 'd');
	if (!near) return f;
	f.box([0, 1.17, -0.1], [1.2, 0.1, 0.8], coat(0x565c60, 0.5), 'd');
	for (const x of [-0.5, 0.5])
		for (const z of [-0.36, 0.36])
			f.put([x, 0.09, z], 0, () => f.tube(hoop(0.06, 8), 0.032, RUBBER, 4, true));
	return f;
}

/** Four and a half metres of steel with a flat lantern that lights only the path. Its light is
 * drawn by the material: whatever has a roughness over one is a lamp. */
export const GLOW = 2;
export function lamp(near: boolean): Form {
	const n = near ? 10 : 5;
	const f = new Form().turned(
		[
			[0.085, 0],
			[0.085, 0.7],
			[0.05, 0.75],
			[0.038, 4.3],
			[0, 4.34]
		],
		STEEL,
		n
	);
	f.turned(
		[
			[0.05, 4.24],
			[0.24, 4.36],
			[0.25, 4.42],
			[0.08, 4.5],
			[0, 4.52]
		],
		STEEL,
		n
	);
	f.turned(
		[
			[0.22, 4.35],
			[0.05, 4.24]
		].reverse() as [number, number][],
		coat(0xffe2b8, GLOW),
		n
	);
	return f;
}

/** Two metres of railing between posts: a round rail to hold and thin bars below. */
export function railing(near: boolean): Form {
	const f = new Form();
	f.tube(
		[
			[-1, 1.05, 0],
			[1, 1.05, 0]
		],
		0.026,
		STEEL,
		near ? 7 : 4
	);
	f.tube(
		[
			[-1, 0.12, 0],
			[1, 0.12, 0]
		],
		0.016,
		STEEL,
		4
	);
	f.box([-1, -0.1, 0], [0.05, 1.14, 0.05], STEEL, 'd');
	const n = near ? 16 : 8;
	for (let i = 1; i < n; i++)
		f.box([-1 + (2 * i) / n, 0.12, 0], [near ? 0.014 : 0.02, 0.92, 0.014], STEEL, 'ud');
	return f;
}

/** Two metres and forty of a low concrete wall with its coping; it goes on into the ground. So
 * plain that one shape does for near and far. */
export function wall(): Form {
	const f = new Form().box([0, -0.5, 0], [2.4, 1.16, 0.26], CONCRETE, 'd');
	// A groove under the coping throws a line of shade; the joint is a finger wide.
	f.box([0, 0.66, 0], [2.4, 0.015, 0.22], CONCRETE, 'ud');
	return f.box([0, 0.675, 0], [2.386, 0.085, 0.36], COPING);
}

/** A metre of dressed stone, 0.4 deep and 0.4 high; flights, rows to sit on and edges are laid of
 * it. Its top is at 0, so that a step is set by the height one treads on. */
export function block(near: boolean): Form {
	const f = new Form();
	if (!near) return f.box([0, -0.4, 0], [1, 0.4, 0.4], STONE, 'd');
	const [w, d, r] = [0.497, 0.2, 0.014];
	const ring = (o: number): V3[] => [
		[-w + o, 0, d - o],
		[w - o, 0, d - o],
		[w - o, 0, -d + o],
		[-w + o, 0, -d + o]
	];
	const at = (p: V3, y: number): V3 => [p[0], y, p[2]];
	const [top, side] = [ring(r), ring(0)];
	f.quad(top[0]!, top[1]!, top[2]!, top[3]!, STONE);
	for (let i = 0; i < 4; i++) {
		const j = (i + 1) % 4;
		f.quad(at(side[i]!, -r), at(side[j]!, -r), top[j]!, top[i]!, STONE, 1.12);
		f.quad(at(side[i]!, -0.4), at(side[j]!, -0.4), at(side[j]!, -r), at(side[i]!, -r), STONE, 0.9);
	}
	return f;
}

/** A post with a hooded board and the ring on it, a line coiled below: there for thirty years. */
export function lifering(near: boolean): Form {
	const f = new Form().box([0, 0, 0], [0.09, 1.9, 0.09], RED, 'd');
	f.box([0, 0.95, 0.06], [0.86, 0.9, 0.025], WHITE);
	f.box([0, 1.86, 0.12], [0.96, 0.03, 0.26], RED);
	const n = near ? 24 : 10;
	f.skin(
		n,
		near ? 8 : 5,
		(u, v) => {
			const [a, b] = [u * Math.PI * 2, -v * Math.PI * 2];
			const r = 0.29 + 0.062 * Math.cos(b);
			return [Math.cos(a) * r, 1.42 + Math.sin(a) * r, 0.13 + 0.05 * Math.sin(b)];
		},
		(u) => ((u * 4 + 0.13) % 1 < 0.26 ? WHITE : coat(0xd9481c, 0.55))
	);
	if (near) f.tube(hoop(0.4, 18, 0, 1.42, 0.12), 0.007, coat(0xcfc6a8, 0.9), 4, true);
	return f;
}

/** A board on a post: what is allowed here, in three rows nobody reads. */
export function sign(near: boolean): Form {
	const f = new Form().tube(
		[
			[0, 0, 0],
			[0, 2.2, 0]
		],
		0.03,
		ZINC,
		near ? 8 : 4
	);
	const green = coat(0x2f5a3f, 0.5);
	f.box([0, 1.35, 0.045], [0.62, 0.8, 0.012], green);
	if (!near) return f;
	const flat = (x: number, y: number, w: number, h: number, c: Coat) =>
		f.quad([x, y, 0.053], [x + w, y, 0.053], [x + w, y + h, 0.053], [x, y + h, 0.053], c);
	flat(-0.27, 2.02, 0.54, 0.07, WHITE);
	for (let r = 0; r < 3; r++) {
		flat(-0.27, 1.78 - r * 0.17, 0.12, 0.12, r === 1 ? RED : WHITE);
		flat(-0.11, 1.85 - r * 0.17, 0.36, 0.025, WHITE);
		flat(-0.11, 1.8 - r * 0.17, 0.29, 0.02, WHITE);
	}
	return f;
}

/** A knee-high oak post that keeps cars off the grass. */
export const post = (near: boolean): Form =>
	new Form().turned(
		[
			[0.085, -0.1],
			[0.085, 0.66],
			[0.06, 0.72],
			[0, 0.73]
		],
		coat(0x7d6a50, 0.92),
		near ? 9 : 5
	);
