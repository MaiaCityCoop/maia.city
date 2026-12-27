// The old yews beside the stairs: wider than a wing of the hall is deep, egg-shaped, nearly black,
// several trunks under one crown. No plant of the city looks like that, so they are grown here.
import { chance } from '../../people/random';
import { Clay, type V3 } from '../look/clay';

/** Half as thick as a trunk at its foot, and how much farther apart they stand under the crown. */
const [THICK, SPREAD] = [0.24, 1.6];

/** The crown's radius at a height from 0 to 1, as a share of its widest: an egg standing on its
 * blunt end, round at the top and drawn in a little over the trunks. */
const egg = (t: number): number =>
	t > 0.4
		? Math.sqrt(Math.max(1 - ((t - 0.4) / 0.6) ** 2.3, 0))
		: Math.sqrt(1 - ((0.4 - t) / 0.52) ** 2);

/** Metres from the middle of its trunks to the outside of the last at knee height. */
export const boles = (wide: number): number => wide * 0.07 * SPREAD * 0.8 + THICK;

export function yew(tall: number, wide: number, fine: boolean): Clay {
	const c = new Clay();
	const [foot, high] = [tall * 0.13, tall * 0.87];
	/** A crown is a heap of boughs: lumps as big as a man, smaller ones on them. */
	const lump = (u: number, t: number) =>
		0.86 +
		0.09 * Math.sin(u * 5 + t * 9) * Math.sin(t * 13 - u * 2) +
		0.07 * Math.sin(u * 11 - t * 17) +
		0.04 * Math.sin(u * 23 + t * 31);
	const at = (u: number, t: number, more = 0): V3 => {
		const r = (wide / 2) * egg(t) * lump(u, t) + more;
		return [Math.cos(u) * r, foot + high * t, Math.sin(u) * r];
	};
	const [round, rows] = fine ? [26, 15] : [12, 7];
	c.of(0x2b3d1f, 'green');
	const first = c.corners;
	for (let j = 0; j <= rows; j++)
		for (let i = 0; i <= round; i++) {
			const [u, t] = [(i / round) * Math.PI * 2, j / rows];
			const p = at(u, t);
			const n: V3 = [Math.cos(u), (t - 0.42) * 1.9, Math.sin(u)];
			// Between the boughs it is dark, and darkest underneath.
			const shade = (0.35 + 0.65 * Math.min(t * 2.4, 1)) * (0.55 + 3 * (lump(u, t) - 0.8));
			c.corner(p, n, [u * wide * 0.5, t * high], Math.max(shade, 0.15));
			if (!i || !j) continue;
			const k = first + j * (round + 1) + i;
			c.index.push(k - round - 2, k, k - round - 1, k - round - 2, k - 1, k);
		}
	// Sprays of needles that stand out of it all round, so that its edge is no line.
	const sprays = fine ? 1500 : 90;
	for (let k = 0; k < sprays; k++) {
		const t = 0.02 + 0.97 * chance(k, 1);
		const u = chance(k, 2) * Math.PI * 2;
		const [size, out] = [(fine ? 0.26 : 1) * (0.6 + 0.8 * chance(k, 3)), chance(k, 4)];
		const p = at(u, t, -0.1);
		const up = (t - 0.4) * 1.3 + (chance(k, 5) - 0.6) * 0.9;
		const tip: V3 = [
			p[0] + Math.cos(u) * size * (0.8 + out * 0.7),
			p[1] + up * size,
			p[2] + Math.sin(u) * size * (0.8 + out * 0.7)
		];
		const turn = u + Math.PI / 2 + (chance(k, 6) - 0.5);
		const [sx, sz] = [Math.cos(turn) * size * 0.42, Math.sin(turn) * size * 0.42];
		const lean = (chance(k, 7) - 0.5) * size * 0.7;
		const n: V3 = [Math.cos(u), 0.5 + up * 0.5, Math.sin(u)];
		c.of(chance(k, 8) < 0.4 ? 0x506b2e : 0x35491f, 'green');
		const i = c.corner([p[0] - sx, p[1] - lean, p[2] - sz], n, [0, 0], 0.7);
		c.corner([p[0] + sx, p[1] + lean, p[2] + sz], n, [0.4, 0], 0.7);
		c.corner(tip, n, [0.2, 0.5], 1.25);
		c.index.push(i, i + 1, i + 2);
	}
	for (let k = 0; k < 4; k++) {
		const u = k * 1.7 + 0.4;
		const [x, z] = [Math.cos(u) * wide * 0.07, Math.sin(u) * wide * 0.07];
		c.of(0x3a2a1e, 'rust').tube(
			[
				[x, -0.3, z],
				[x * SPREAD, foot * 1.1, z * SPREAD],
				[x * 2.6, foot * 2.4, z * 2.6]
			],
			[THICK, 0.17, 0.12],
			fine ? 7 : 4
		);
	}
	return c;
}
