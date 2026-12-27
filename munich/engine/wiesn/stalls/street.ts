// What stands along the lanes: masts with banners and rings of fir, strings of coloured bulbs from
// mast to mast, tables with benches and one-litre glasses, and the gate at the northern end.
import { Clay, type V3 } from '../look/clay';
import { garland, geraniums, lampBand, lantern } from '../look/dress';
import { signOf } from '../look/signs';
import { GATE } from '../site';

const MAST = 9.5;
export const STRING = { from: 6.6, sag: 0.9 } as const;

/** A blue ribbon that winds up the mast. */
function ribbon(c: Clay): void {
	c.of(0x2566a8);
	const wind = (t: number, up: number): V3 => {
		const a = t * Math.PI * 2 * 7;
		return [Math.cos(a) * 0.165, 0.3 + t * 5.6 + up, Math.sin(a) * 0.165];
	};
	for (let i = 0; i < 84; i++) {
		const [s, t] = [i / 84, (i + 1) / 84];
		c.quad(wind(s, 0), wind(t, 0), wind(t, 0.24), wind(s, 0.24));
	}
}

/** Flowers in the wreath and a lantern on each side. */
function dressed(c: Clay, ring: readonly V3[]): void {
	for (let k = 0; k < 8; k++) {
		const [x, y, z] = ring[Math.round((k * 12) / 8)]!;
		c.of(k % 2 ? 0xd2382a : 0xf2ecd8, 'flowers').turned(
			[x, y - 0.14, z],
			[
				[0.02, 0],
				[0.17, 0.08],
				[0.17, 0.18],
				[0.02, 0.27]
			],
			5
		);
	}
	lantern(c, [0.55, 5.4, 0], 1.3)
		.of(0x1d1c1a, 'metal')
		.tube(
			[
				[0, 5.5, 0],
				[0.55, 5.45, 0]
			],
			0.025,
			4
		);
	lantern(c, [-0.55, 5.4, 0], 1.3)
		.of(0x1d1c1a, 'metal')
		.tube(
			[
				[0, 5.5, 0],
				[-0.55, 5.45, 0]
			],
			0.025,
			4
		);
}

/** A tall mast wound with fir, a wreath under its top and two lozenge banners. */
export function mast(fine: boolean): Clay {
	const c = new Clay();
	c.of(0xe9e6da, 'paint').turned(
		[0, -0.3, 0],
		[
			[0.16, 0],
			[0.13, 5],
			[0.1, MAST]
		],
		fine ? 10 : 5
	);
	if (fine) ribbon(c);
	const ring = Array.from({ length: 13 }, (_, i): V3 => {
		const a = (i / 12) * Math.PI * 2;
		return [Math.cos(a) * 0.85, 6.9, Math.sin(a) * 0.85];
	});
	c.of(0x2f4a22, 'green').tube(ring, 0.15, fine ? 6 : 3);
	c.of(0x9a9484, 'metal').tube(
		[
			[-0.85, 6.9, 0],
			[0, 7.7, 0],
			[0.85, 6.9, 0]
		],
		0.02,
		3
	);
	if (fine) dressed(c, ring);
	const arm = MAST - 0.5;
	c.of(0x8a8474, 'metal').tube(
		[
			[-1.1, arm, 0],
			[1.1, arm, 0]
		],
		0.03,
		3
	);
	for (const side of [-1, 1]) {
		c.of(0xffffff, 'lozenge');
		const x = side * 0.62;
		const at = (t: number, u: number): V3 => [
			x + u,
			arm - 0.05 - t * 2,
			0.1 * Math.sin(t * 4 + side) * t
		];
		for (let i = 0; i < 4; i++)
			c.quad(at((i + 1) / 4, -0.42), at((i + 1) / 4, 0.42), at(i / 4, 0.42), at(i / 4, -0.42));
	}
	c.of(0xd2a230, 'metal').turned(
		[0, MAST - 0.3, 0],
		[
			[0.03, 0],
			[0.16, 0.14],
			[0.02, 0.34]
		],
		8
	);
	return c;
}

const HUES = [0xff3b20, 0xffb02a, 0x2f8cff, 0x35d65a, 0xffc860] as const;
/** Bulbs on a wire along +x from nought, hanging through in the middle. */
export function string(long: number, fine: boolean): Clay {
	const c = new Clay();
	const y = (t: number) => -STRING.sag * 4 * t * (1 - t);
	const line = Array.from({ length: 13 }, (_, i): V3 => [(i / 12) * long, y(i / 12), 0]);
	c.of(0x141412).tube(line, 0.012, 3);
	const n = Math.round(long / (fine ? 0.62 : 1.24));
	for (let i = 1; i < n; i++) {
		const t = i / n;
		c.of(HUES[i % HUES.length]!, 'glow');
		const size = fine ? 0.05 : 0.07;
		c.turned(
			[t * long, y(t) - size * 2.4, 0],
			[
				[0.005, 0],
				[size, size * 0.9],
				[size * 0.6, size * 2.2]
			],
			fine ? 6 : 3
		);
	}
	return c;
}

/** A glass of one litre: amber with white foam and a handle. */
function mug(c: Clay, x: number, z: number, y: number, full: number): void {
	c.of(0xd98a12, 'metal').turned(
		[x, y, z],
		[
			[0.052, 0],
			[0.056, 0.2 * full]
		],
		7
	);
	c.of(0xf6f1e2).turned(
		[x, y + 0.2 * full, z],
		[
			[0.056, 0],
			[0.058, 0.045],
			[0.02, 0.06]
		],
		7
	);
	c.of(0xb8b4a4, 'metal').tube(
		[
			[x + 0.055, y + 0.16, z],
			[x + 0.105, y + 0.14, z],
			[x + 0.1, y + 0.06, z],
			[x + 0.055, y + 0.04, z]
		],
		0.011,
		3
	);
}

/** A folding table and its two benches, 2.2 metres long, along x. */
export function tableSet(seed: number, fine: boolean): Clay {
	const c = new Clay();
	c.of(0xc98a3c, 'wood').box([0, 0.755, 0], [2.2, 0.035, 0.5]);
	for (const side of [-1, 1]) c.box([0, 0.465, side * 0.62], [2.2, 0.03, 0.25]);
	if (!fine) return c;
	c.of(0x2f5a34, 'metal');
	for (const end of [-0.82, 0.82]) {
		for (const s of [-0.2, 0.2]) c.box([end, 0.37, s], [0.03, 0.74, 0.03]);
		for (const side of [-1, 1]) c.box([end, 0.225, side * 0.62], [0.03, 0.45, 0.2]);
	}
	for (let k = 0; k < 7; k++) {
		const luck = Math.abs(Math.sin(seed * 7.1 + k * 3.7));
		mug(
			c,
			-0.92 + k * 0.3,
			(k % 2 ? 0.14 : -0.14) + (luck - 0.5) * 0.08,
			0.773,
			0.35 + 0.65 * luck
		);
	}
	c.of(0xe9e4d6).box([0.32, 0.785, -0.02], [0.26, 0.02, 0.26], 0.4);
	c.of(0x9c5a22, 'rust').turned(
		[0.32, 0.79, -0.02],
		[
			[0.1, 0],
			[0.09, 0.04],
			[0.02, 0.07]
		],
		7
	);
	return c;
}

/** A piece of low fence with a box of flowers on it, two metres, along x. */
export function fence(fine: boolean, near = false): Clay {
	const c = new Clay();
	c.of(0xe9e4d2, 'planks').box([0, 0.5, 0], [2, 0.8, 0.05]);
	c.of(0x2f6aa4).box([0, 0.93, 0], [2, 0.08, 0.1]);
	if (!fine) return c;
	for (const x of [-0.97, 0.97]) c.box([x, 0.5, 0], [0.1, 1, 0.1]);
	c.of(0x5a3a20, 'planks').box([0, 1.04, 0], [1.8, 0.16, 0.24]);
	if (near) return geraniums(c, -0.94, 0.94, 1.1, 0, 340);
	c.of(0xc8281e, 'flowers');
	for (const [x, wide, high] of [
		[-0.62, 0.36, 0.3],
		[0, 0.4, 0.36],
		[0.6, 0.38, 0.28]
	] as const)
		c.quad(
			[x - wide, 0.98, 0.16],
			[x + wide, 0.98, 0.16],
			[x + wide, 1.1 + high, 0],
			[x - wide, 1.06 + high, 0]
		).quad(
			[x + wide, 0.98, -0.16],
			[x - wide, 0.98, -0.16],
			[x - wide, 1.06 + high, 0],
			[x + wide, 1.1 + high, 0]
		);
	return c;
}

/** The gate over the northern end of the central street, looking along +z. */
export function gate(): Clay {
	const c = new Clay();
	const [w, h] = [GATE.wide / 2, GATE.tall];
	for (const side of [-1, 1]) {
		c.of(0xf0ead6, 'planks').box([side * w, 3.6, 0], [2.2, 7.2, 1.6]);
		c.of(0x2566a8)
			.box([side * w, 7.3, 0], [2.7, 0.3, 2.1])
			.box([side * w, 0.3, 0], [2.5, 0.6, 1.9]);
		c.of(0xffffff, 'lozenge').box([side * w, 4, 0.02], [1.3, 5, 1.64]);
		c.of(0x5c8f7d, 'metal').turned(
			[side * w, 7.4, 0],
			[
				[1.2, 0],
				[0.8, 0.8],
				[1, 1.6],
				[0.4, 2.4],
				[0.03, 3.6]
			],
			10
		);
		garland(c, [side * w - 1.1, 7], [side * w + 1.1, 7], 0.95, 2, 0.4);
	}
	const arch = Array.from({ length: 13 }, (_, i): [number, number] => {
		const t = i / 12;
		return [-w + 1 + t * (w * 2 - 2), 6 + (h - 7.6) * 4 * t * (1 - t)];
	});
	const upper = arch.map(([x, y]): [number, number] => [x, y + 2.3]).reverse();
	c.of(0xf0ead6).plate([...arch, ...upper], 0.3, 0.6);
	lampBand(c, arch, 0.42, 0x2566a8);
	lampBand(c, [...upper].reverse(), 0.42, 0x2566a8);
	const { at, size } = signOf('Willkommen auf der Wiesn');
	for (const face of [1, -1]) {
		const z = face * 0.36;
		const [y0, y1] = [h - 1.45, h + 0.05];
		c.of(0x2566a8, 'sign').pane(
			[-face * 8, y0, z],
			[face * 8, y0, z],
			[face * 8, y1, z],
			[-face * 8, y1, z],
			[at[0] + size[0] * 0.2, at[1]],
			[size[0] * 0.6, size[1]]
		);
	}
	garland(c, [-w + 1.2, 6.3], [w - 1.2, 6.3], 0.6, 9, 0.8, 0.2);
	return c;
}
