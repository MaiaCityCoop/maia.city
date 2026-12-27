// A coarse map of the centre for the shader: how far the next kerb and the next wall are, where
// on its lane a point of the road lies, and where grass grows. The paving reads from it where
// wheels polish, where dirt gathers and where blades stand.
import { CORE, type Pt } from '../../../city/geo';
import { inCore, type Plan, type Way } from '../../../bake/streets';
import { FIELD, LANE_STEPS, NEAR_EDGE } from '../kinds';
import type { Edge } from './carriage';
import { drives } from './joints';
import { LANE } from './widths';

const { size, step } = FIELD;
const BETWEEN = 128 + LANE_STEPS / 2;

/** Calls back for every texel near a segment, with its distance and its place beside it. */
function stamp(
	a: Pt,
	b: Pt,
	reach: number,
	call: (texel: number, off: number, side: number) => void
): void {
	const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
	const long = Math.hypot(ex, ez);
	if (long < 1e-6) return;
	const [dx, dz] = [ex / long, ez / long];
	const col = (x: number) => (x - CORE.minX) / step - 0.5;
	const row = (z: number) => (z - CORE.minZ) / step - 0.5;
	const i0 = Math.max(0, Math.ceil(col(Math.min(a[0], b[0]) - reach)));
	const i1 = Math.min(size - 1, Math.floor(col(Math.max(a[0], b[0]) + reach)));
	const j0 = Math.max(0, Math.ceil(row(Math.min(a[1], b[1]) - reach)));
	const j1 = Math.min(size - 1, Math.floor(row(Math.max(a[1], b[1]) + reach)));
	for (let j = j0; j <= j1; j++)
		for (let i = i0; i <= i1; i++) {
			const x = CORE.minX + (i + 0.5) * step - a[0];
			const z = CORE.minZ + (j + 0.5) * step - a[1];
			const s = Math.min(Math.max(x * dx + z * dz, 0), long);
			const off = Math.hypot(x - dx * s, z - dz * s);
			if (off <= reach) call(j * size + i, off, z * dx - x * dz);
		}
}

function lanes(out: Uint8Array, ways: readonly Way[]): void {
	const best = new Float32Array(size * size).fill(Infinity);
	for (const way of ways) {
		if (!drives(way) || !inCore(way.line)) continue;
		// In a narrow street everyone drives in the same two ruts.
		const n = way.width / way.lanes < 2.6 ? 1 : way.lanes;
		const each = Math.min(LANE, way.width / n);
		const shift = n % 2 ? 0 : 0.5;
		for (let i = 1; i < way.line.length; i++)
			stamp(way.line[i - 1]!, way.line[i]!, way.width / 2 + 2, (texel, off, side) => {
				if (off >= best[texel]!) return;
				best[texel] = off;
				const lane = 128 + (side / each + shift) * LANE_STEPS;
				out[texel * 4] = Math.min(Math.max(Math.round(lane), 0), 255);
			});
	}
}

/** The share of each texel that grass covers, from nine points in it. */
function lawns(out: Uint8Array, triangles: readonly number[][]): void {
	const fine = step / 3;
	const hits = new Uint8Array(size * size);
	for (const [ax, az, bx, bz, cx, cz] of triangles as [
		number,
		number,
		number,
		number,
		number,
		number
	][]) {
		const twice = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
		if (Math.abs(twice) < 1e-6) continue;
		const lo = (v: number, from: number) => Math.max(0, Math.ceil((v - from) / fine - 0.5));
		const hi = (v: number, from: number) =>
			Math.min(size * 3 - 1, Math.floor((v - from) / fine - 0.5));
		for (let j = lo(Math.min(az, bz, cz), CORE.minZ); j <= hi(Math.max(az, bz, cz), CORE.minZ); j++)
			for (
				let i = lo(Math.min(ax, bx, cx), CORE.minX);
				i <= hi(Math.max(ax, bx, cx), CORE.minX);
				i++
			) {
				const x = CORE.minX + (i + 0.5) * fine;
				const z = CORE.minZ + (j + 0.5) * fine;
				const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / twice;
				const v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / twice;
				if (u >= 0 && v >= 0 && u + v <= 1) hits[Math.floor(j / 3) * size + Math.floor(i / 3)]!++;
			}
	}
	for (let i = 0; i < hits.length; i++)
		out[i * 4 + 1] = Math.round((Math.min(hits[i]!, 9) / 9) * 255);
}

/** Inside a house a wall is at hand everywhere; nobody sees that floor. */
function indoors(out: Uint8Array, ring: readonly Pt[]): void {
	const rows = ring.map((p) => (p[1] - CORE.minZ) / step - 0.5);
	const j1 = Math.min(size - 1, Math.floor(Math.max(...rows)));
	for (let j = Math.max(0, Math.ceil(Math.min(...rows))); j <= j1; j++) {
		const z = CORE.minZ + (j + 0.5) * step;
		const hits: number[] = [];
		for (let i = 1; i < ring.length; i++) {
			const [[ax, az], [bx, bz]] = [ring[i - 1]!, ring[i]!];
			if (az > z !== bz > z) hits.push(((bx - ax) * (z - az)) / (bz - az) + ax);
		}
		hits.sort((a, b) => a - b);
		for (let k = 0; k + 1 < hits.length; k += 2) {
			const from = Math.max(0, Math.ceil((hits[k]! - CORE.minX) / step - 0.5));
			const to = Math.min(size - 1, Math.floor((hits[k + 1]! - CORE.minX) / step - 0.5));
			for (let i = from; i <= to; i++) out[(j * size + i) * 4 + 3] = 0;
		}
	}
}

/** Four maps, one after the other: place on the lane, grass, distance to a kerb and to a wall. */
export function fieldOf(plan: Plan, kerbs: readonly Edge[], lawn: readonly number[][]): Uint8Array {
	const out = new Uint8Array(size * size * 4);
	for (let i = 0; i < out.length; i += 4) out.set([BETWEEN, 0, 255, 255], i);
	lanes(out, plan.ways);
	lawns(out, lawn);
	const near = (channel: number, a: Pt, b: Pt) =>
		stamp(a, b, NEAR_EDGE, (texel, off) => {
			const at = texel * 4 + channel;
			out[at] = Math.min(out[at]!, Math.round((off / NEAR_EDGE) * 255));
		});
	for (const { a, b } of kerbs) near(2, a, b);
	for (const ring of plan.fronts.rings) {
		if (!inCore(ring)) continue;
		for (let i = 1; i < ring.length; i++) near(3, ring[i - 1]!, ring[i]!);
		indoors(out, ring);
	}
	const all = size * size;
	const packed = new Uint8Array(all * 4);
	for (let c = 0; c < 4; c++)
		for (let i = 0; i < all; i++)
			packed[c * all + i] = Math.round(out[i * 4 + c]! / FIELD.steps[c]!);
	return packed;
}
