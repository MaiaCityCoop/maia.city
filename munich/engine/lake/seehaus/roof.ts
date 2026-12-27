// The roofs of the Seehaus: sheets of metal in narrow bays that swing out flat over the eaves and
// climb steeply to a small flat top, with eyebrows where the great arched windows push through.
import type { Mould, V3 } from './mould';
import { unit } from './mould';
import { type Side, sideOf, WAYS, type Way } from './side';
import { type Block, baseOf } from './site';

/** How far the eaves reach over the walls. */
export const OVER = 0.8;
/** An arched window: the middle of it along its wall, half its width, where its arch begins. */
export type Arch = { u: number; r: number; spring: number };
/** How much wider the eyebrow is than the window under it. */
const BROW = 0.42;

/** Share of the climb at a share of the way in: flat at the eaves, steep above. */
const swing = (t: number) => 0.4 * t + 0.6 * t ** 1.9;

function heightAt(b: Block, arches: readonly Arch[], u: number, t: number): number {
	let y = b.climb * swing(t);
	for (const { u: middle, r, spring } of arches) {
		const [far, big] = [Math.abs(u - middle), r + BROW];
		if (far < big) y = Math.max(y, spring - b.eaves + Math.sqrt(big * big - far * far));
	}
	return y;
}

/** Where the sheets are divided along the eaves: evenly, and finely round each eyebrow. */
function columns(long: number, arches: readonly Arch[]): number[] {
	const out: number[] = [];
	const n = Math.ceil((long + OVER * 2) / 1.3);
	for (let i = 0; i <= n; i++) out.push(-OVER + ((long + OVER * 2) * i) / n);
	for (const { u, r } of arches)
		for (let i = 0; i <= 18; i++) out.push(u - Math.cos((i / 18) * Math.PI) * (r + BROW) * 1.0005);
	return out.sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1]! > 0.004);
}

function sheet(m: Mould, b: Block, side: Side, arches: readonly Arch[]): V3[] {
	const [topU, topN] =
		side.way === 'west' || side.way === 'east' ? [b.top[1], b.top[0]] : [b.top[0], b.top[1]];
	const inU = OVER + (side.long * (1 - topU)) / 2;
	const inN = OVER + (side.deep * (1 - topN)) / 2;
	const point = (u: number, t: number): V3 =>
		side.at(u, OVER - t * inN, baseOf(b) + b.eaves + heightAt(b, arches, u, t));
	const us = columns(side.long, arches);
	const rows = 11;
	const first = m.corners;
	const front: V3[] = [];
	for (let k = 0; k <= rows; k++) {
		const t = (k / rows) ** 1.25;
		for (const wish of us) {
			const u = Math.min(Math.max(wish, -OVER + t * inU), side.long + OVER - t * inU);
			const p = point(u, t);
			const [l, r] = [point(u - 0.03, t), point(u + 0.03, t)];
			const [below, above] = [point(u, Math.max(t - 0.01, 0)), point(u, t + 0.01)];
			const [a, c] = [
				[r[0] - l[0], r[1] - l[1], r[2] - l[2]],
				[above[0] - below[0], above[1] - below[1], above[2] - below[2]]
			] as [V3, V3];
			const n = unit([
				a[1] * c[2] - a[2] * c[1],
				a[2] * c[0] - a[0] * c[2],
				a[0] * c[1] - a[1] * c[0]
			]);
			m.corner(p, n, [u, t * inN * 1.25]);
			if (!k) front.push(p);
		}
	}
	const w = us.length;
	for (let k = 0; k < rows; k++)
		for (let i = 0; i + 1 < w; i++) {
			const a = first + k * w + i;
			m.index.push(a, a + 1, a + w + 1, a, a + w + 1, a + w);
		}
	return front;
}

/** Roof, gutter and the chimney boxes on top of one block. */
export function roofOver(
	metal: Mould,
	b: Block,
	arches: Partial<Record<Way, readonly Arch[]>>
): void {
	for (const way of WAYS) {
		const side = sideOf(b, way);
		metal.tint = [1, 1, 1];
		const front = sheet(metal, b, side, arches[way] ?? []);
		// The gutter follows the eaves up and over the eyebrows, as a thick dark lip.
		metal.tint = [0.55, 0.56, 0.56];
		metal.tube(
			front.map(([x, y, z]) => [x, y - 0.05, z] as V3),
			0.085,
			6
		);
	}
	const y = baseOf(b) + b.eaves + b.climb;
	const [cx, cz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
	const [w, d] = [(b.x1 - b.x0) * b.top[0], (b.z1 - b.z0) * b.top[1]];
	metal.tint = [0.8, 0.8, 0.8];
	metal.box([cx, y - 0.02, cz], [w + 0.1, 0.1, d + 0.1]);
	const ends = d > 6 ? [-1, 1] : [0];
	for (const s of ends) {
		const z = cz + s * (d / 2 - 0.6);
		metal.tint = [0.86, 0.8, 0.74];
		metal.box([cx, y + 0.45, z], [Math.max(w, 1.5), 1.1, 1.15]);
		metal.tint = [0.5, 0.5, 0.5];
		metal.box([cx, y + 1.04, z], [Math.max(w, 1.5) + 0.3, 0.1, 1.45]);
	}
}

/** Height of the bare roof over the floor at a distance in from the wall of a side. */
export function roofAt(b: Block, side: Side, inward: number): number {
	const topN = side.way === 'west' || side.way === 'east' ? b.top[0] : b.top[1];
	const inN = OVER + (side.deep * (1 - topN)) / 2;
	return b.eaves + b.climb * swing(Math.min((inward + OVER) / inN, 1));
}
