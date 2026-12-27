// The small things that lie between the glasses: beer mats and a used napkin, a telephone and
// keys, a stoneware pot with knives and forks beside salt and pepper. Three little still lifes,
// each one model, so a hundred tables of them cost three draw calls.
import type { V2, V3 } from './mould';
import { Mould } from './mould';

const PAPER: V3 = [0.8, 0.78, 0.72];

/** A square mat of pressed paper with soft corners, a printed ring and no name on it. */
function mat(m: Mould, x: number, z: number, y: number, turn: number, ink: V3): void {
	const flat = (r: number, up: number, round: number, tint: V3) => {
		m.tint = tint;
		const first = m.corners;
		const n = 24;
		for (let i = 0; i < n; i++) {
			const a = (i / n) * Math.PI * 2;
			const [c, s] = [Math.cos(a), Math.sin(a)];
			const far = r / (Math.abs(c) ** round + Math.abs(s) ** round) ** (1 / round);
			const [px, pz] = [c * far, s * far];
			m.corner(
				[
					x + px * Math.cos(turn) - pz * Math.sin(turn),
					y + up,
					z + px * Math.sin(turn) + pz * Math.cos(turn)
				],
				[0, 1, 0],
				[px, pz]
			);
		}
		for (let i = 1; i + 1 < n; i++) m.index.push(first, first + i + 1, first + i);
	};
	flat(0.047, 0.0016, 7, PAPER);
	flat(0.038, 0.0019, 2, ink);
	flat(0.032, 0.0022, 2, PAPER);
}

/** A paper napkin somebody has wiped his mouth with. */
function napkin(m: Mould, x: number, z: number): void {
	m.tint = [0.86, 0.85, 0.82];
	const n = 8;
	const at = (i: number, j: number): V3 => {
		const [a, b] = [i / n - 0.5, j / n - 0.5];
		const up = 0.009 + 0.008 * Math.sin(i * 1.3 + j * 0.7) * Math.cos(j * 1.7 - i * 0.6);
		return [x + a * 0.13 + 0.012 * Math.sin(j * 3.1), up, z + b * 0.11 + 0.01 * Math.sin(i * 2.7)];
	};
	for (let i = 0; i < n; i++)
		for (let j = 0; j < n; j++) m.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
}

function pot(m: Mould): void {
	m.tint = [0.36, 0.37, 0.39];
	const line: V2[] = [
		[0.05, 0],
		[0.056, 0.02],
		[0.056, 0.105],
		[0.052, 0.112],
		[0.049, 0.1],
		[0.001, 0.09]
	];
	m.turned([0, 0, 0], line, 14);
	for (let i = 0; i < 9; i++) {
		const a = i * 2.4;
		const [x, z] = [Math.cos(a) * 0.024, Math.sin(a) * 0.024];
		m.tint = i % 3 ? [0.52, 0.52, 0.52] : [0.2, 0.1, 0.05];
		m.tube([[x, 0.09, z] as V3, [x * 2.1, 0.19 + (i % 4) * 0.008, z * 2.1]], 0.0045, 4);
	}
	m.tint = PAPER;
	m.box([0.01, 0.14, 0.005], [0.05, 0.09, 0.012], 0.5);
	for (const [x, cap] of [
		[0.1, 0.55],
		[0.135, 0.08]
	] as const) {
		m.tint = [0.62, 0.62, 0.6];
		m.turned(
			[x, 0, 0.03],
			[
				[0.016, 0],
				[0.014, 0.06],
				[0.013, 0.062]
			],
			9
		);
		m.tint = [cap, cap, cap];
		m.turned(
			[x, 0.06, 0.03],
			[
				[0.0145, 0],
				[0.0145, 0.014],
				[0.001, 0.02]
			],
			9
		);
	}
}

export function setting(kind: 0 | 1 | 2): Mould {
	const m = new Mould();
	if (kind === 0) {
		mat(m, 0, 0, 0, 0.3, [0.03, 0.09, 0.3]);
		mat(m, 0.13, 0.05, 0, 1, [0.4, 0.04, 0.03]);
		mat(m, 0.118, 0.041, 0.0022, 0.4, [0.03, 0.09, 0.3]);
		napkin(m, -0.14, 0.06);
	} else if (kind === 1) {
		mat(m, 0.12, -0.02, 0, 0.9, [0.4, 0.04, 0.03]);
		m.tint = [0.018, 0.019, 0.022];
		m.slab([0, 0.0045, 0], 0.148, 0.008, 0.071, 0.009, 0.002);
		m.tint = [0.4, 0.38, 0.33];
		for (let i = 0; i < 3; i++)
			m.box([-0.12 + i * 0.008, 0.002 + i * 0.002, 0.05], [0.055, 0.002, 0.012], i * 0.7);
	} else pot(m);
	return m;
}
