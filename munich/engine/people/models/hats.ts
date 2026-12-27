// The brim of a hat: the visor of a cap, that grows out of its rim, or a brim all round.
import type { Fine } from './paint';
import { type Shape, unit, type V3 } from './shape';

/** How far to each side of the forehead a visor reaches, as an angle. */
export const VISOR = 0.98;

/** Lays a sheet with an upper and a lower side over a grid of points. */
function sheet(s: Shape, at: (u: number, v: number) => V3, across: number, out: number): void {
	const lifted = (i: number, r: number, lift: number): V3 => {
		const [x, y, z] = at(i / across, r / out);
		return [x, y + lift, z];
	};
	for (const lift of [0.0014, -0.0014]) {
		const first = s.corners.length;
		for (let r = 0; r < out; r++)
			for (let i = 0; i < across; i++) {
				const four: [V3, V3, V3, V3] = [
					lifted(i, r, lift),
					lifted(i, r + 1, lift),
					lifted(i + 1, r + 1, lift),
					lifted(i + 1, r, lift)
				];
				if (lift > 0) s.quad(...four);
				else s.quad(four[3], four[2], four[1], four[0]);
			}
		// One bent sheet, not a row of boards.
		const up = Math.sign(lift);
		for (const c of s.corners.slice(first)) c.n = unit([c.p[0] * 4 * up, up, -0.25 * up]);
	}
}

/** A brim all round, that waves a little. */
export function brim(s: Shape, fine: Fine): void {
	const at = (u: number, k: number): V3 => {
		const a = u * Math.PI * 2;
		const [x, z] = [Math.sin(a), Math.cos(a)];
		const y = 1.7 + 0.012 * Math.sin(a * 2 + 1) * k - 0.022 * k;
		return [x * (0.085 + 0.09 * k), y, z * (0.108 + 0.09 * k) + 0.003];
	};
	const close = fine === 'closest';
	sheet(s, at, close ? 18 : fine ? 10 : 8, close ? 3 : 1);
}

/** A visor: from the rim of the cap forward, as long as a finger, hollow below, no edge at its ends. */
export function visor(s: Shape, rim: (round: number) => V3, fine: Fine): void {
	const at = (u: number, k: number): V3 => {
		const side = 1 - 2 * u;
		const [x, y, z] = rim(side * VISOR);
		const out = 0.068 * k * Math.max(1 - side * side, 0) ** 0.45;
		// It bends down to both sides, the more the further out.
		return [x * (1 - 0.1 * k), y - 0.24 * out - 0.017 * side * side * k, z - out];
	};
	const close = fine === 'closest';
	sheet(s, at, close ? 14 : fine ? 8 : 6, close ? 3 : 1);
}
