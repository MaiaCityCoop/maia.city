// What a straight line meets first on a head: the truth that gates hold the shader's short sums
// against, for an outline, the sky over a place and the way to the sun.
import { sub, type V3 } from '../../engine/people/models/shape';

/** Faces reach over their edges by this share, or lines would slip through between two of them. */
const SEAM = 1e-6;

export class Rays {
	/** One corner and two edges of every triangle. */
	private readonly faces: Float64Array;

	/** `corners` three by three; `wanted` keeps those triangles of which one corner may count. */
	constructor(corners: readonly V3[], wanted: (p: V3) => boolean = () => true) {
		const kept: number[] = [];
		for (let i = 0; i < corners.length; i += 3) {
			const [a, b, c] = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
			if (![a, b, c].some(wanted)) continue;
			kept.push(...a, ...sub(b, a), ...sub(c, a));
		}
		this.faces = new Float64Array(kept);
	}

	/** How far off the first face lies, but for what is nearer than `least`; Infinity without one. */
	first([ox, oy, oz]: V3, [dx, dy, dz]: V3, least = 0): number {
		const f = this.faces;
		let best = Infinity;
		for (let i = 0; i < f.length; i += 9) {
			const [e1x, e1y, e1z] = [f[i + 3]!, f[i + 4]!, f[i + 5]!];
			const [e2x, e2y, e2z] = [f[i + 6]!, f[i + 7]!, f[i + 8]!];
			const [px, py, pz] = [dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x];
			const whole = e1x * px + e1y * py + e1z * pz;
			if (Math.abs(whole) < 1e-12) continue;
			const [tx, ty, tz] = [ox - f[i]!, oy - f[i + 1]!, oz - f[i + 2]!];
			const u = (tx * px + ty * py + tz * pz) / whole;
			if (u < -SEAM || u > 1 + SEAM) continue;
			const [qx, qy, qz] = [ty * e1z - tz * e1y, tz * e1x - tx * e1z, tx * e1y - ty * e1x];
			const v = (dx * qx + dy * qy + dz * qz) / whole;
			if (v < -SEAM || u + v > 1 + SEAM) continue;
			const far = (e2x * qx + e2y * qy + e2z * qz) / whole;
			if (far > least && far < best) best = far;
		}
		return best;
	}
}
