// How deep two things stand in each other, seen from above: boxes that move, posts, rings with
// holes. All in metres. Heights are asked first, for a lamp on a bridge stands over the river path.
import { isPost, type Named } from '../../engine/body';
import { type Block, type Post, wallsOf } from '../../engine/move/solids';
import type { Near } from './town';

type Solid = Named & Block;

/** A turned box: middle, the way it looks, half its length and half its breadth. */
export type Turned = {
	x: number;
	z: number;
	fx: number;
	fz: number;
	half: number;
	wide: number;
	low: number;
	high: number;
};

export const span = (b: Named): [number, number] =>
	isPost(b) ? [b.y - 0.3, b.y + b.tall] : [b.low, b.high];
/** Metres of height two things share. */
export const share = (a: readonly [number, number], b: readonly [number, number]): number =>
	Math.min(a[1], b[1]) - Math.max(a[0], b[0]);

const known = new WeakMap<Solid, readonly number[]>();
/** The walls of a body, x and z of both ends of each: where a way leads through a house is none. */
export function edges(b: Solid): readonly number[] {
	let own = known.get(b);
	if (!own) known.set(b, (own = b.walls ?? b.rings.flatMap(wallsOf)));
	return own;
}

/** Metres from a point to the nearest wall, and whether it lies between them. */
export function within(body: Solid, x: number, z: number): { in: boolean; d: number } {
	const all = edges(body);
	let [odd, least] = [false, Infinity];
	for (let i = 0; i < all.length; i += 4) {
		const [ax, az] = [all[i]!, all[i + 1]!];
		const [ex, ez] = [all[i + 2]! - ax, all[i + 3]! - az];
		if (az > z !== az + ez > z && x < (ex * (z - az)) / ez + ax) odd = !odd;
		const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0), 1);
		const [dx, dz] = [x - ax - ex * t, z - az - ez * t];
		least = Math.min(least, dx * dx + dz * dz);
	}
	return { in: odd, d: Math.sqrt(least) };
}

/** Both ends of every wall and a point at least every so many metres between them. */
export function* points(body: Solid, every: number): Generator<[number, number]> {
	const all = edges(body);
	for (let i = 0; i < all.length; i += 4) {
		const [ax, az] = [all[i]!, all[i + 1]!];
		const [ex, ez] = [all[i + 2]! - ax, all[i + 3]! - az];
		const n = Math.max(Math.ceil(Math.hypot(ex, ez) / every), 1);
		for (let k = 0; k <= n; k++) yield [ax + (ex * k) / n, az + (ez * k) / n];
	}
}

/** How deep one fixed body stands in another, 0 where they only touch or stand apart. */
export function depth(a: Near, b: Near): number {
	const [p, q] = [a.body, b.body];
	if (Math.hypot(a.x - b.x, a.z - b.z) >= a.r + b.r) return 0;
	if (share(span(p), span(q)) < 0.05) return 0;
	if (isPost(p) && isPost(q)) return Math.max(p.r + q.r - Math.hypot(p.x - q.x, p.z - q.z), 0);
	if (isPost(p) || isPost(q)) {
		const [post, block] = (isPost(p) ? [p, q] : [q, p]) as [Named & Post, Solid];
		const { in: inside, d } = within(block, post.x, post.z);
		return inside ? Math.min(d + post.r, 2 * post.r) : Math.max(post.r - d, 0);
	}
	let most = 0;
	for (const [one, other, near] of [
		[p, q, b],
		[q, p, a]
	] as const) {
		if (isPost(one) || isPost(other)) continue;
		for (const [x, z] of points(one, 1)) {
			if (Math.hypot(x - near.x, z - near.z) > near.r) continue;
			const { in: inside, d } = within(other, x, z);
			if (inside && d > most) most = d;
		}
	}
	return most;
}

const halfOf = (q: Turned, x: number, z: number) =>
	Math.abs(q.fx * x + q.fz * z) * q.half + Math.abs(-q.fz * x + q.fx * z) * q.wide;
/** How deep two turned boxes stand in each other. */
export function meet(a: Turned, b: Turned): number {
	const [dx, dz] = [b.x - a.x, b.z - a.z];
	const far = a.half + a.wide + b.half + b.wide;
	if (Math.abs(dx) > far || Math.abs(dz) > far) return 0;
	if (Math.min(a.high, b.high) - Math.max(a.low, b.low) < 0.1) return 0;
	let least = Infinity;
	for (const q of [a, b])
		for (const [x, z] of [
			[q.fx, q.fz],
			[-q.fz, q.fx]
		] as const) {
			const over = halfOf(a, x, z) + halfOf(b, x, z) - Math.abs(dx * x + dz * z);
			if (over <= 0) return 0;
			least = Math.min(least, over);
		}
	return least;
}

/** How deep a turned box stands in a fixed body. */
export function hits(box: Turned, near: Near): number {
	const { body } = near;
	const reach = Math.hypot(box.half, box.wide);
	if (Math.hypot(box.x - near.x, box.z - near.z) > reach + near.r) return 0;
	const [low, high] = span(body);
	if (Math.min(high, box.high) - Math.max(low, box.low) < 0.1) return 0;
	const own = (x: number, z: number): number => {
		const [dx, dz] = [x - box.x, z - box.z];
		return Math.min(
			box.half - Math.abs(dx * box.fx + dz * box.fz),
			box.wide - Math.abs(-dx * box.fz + dz * box.fx)
		);
	};
	if (isPost(body)) return Math.max(own(body.x, body.z) + body.r, 0);
	// Most of who passes a house is nowhere near its wall: one question settles that.
	const { in: inside, d } = within(body, box.x, box.z);
	if (d >= reach) return inside ? d + box.wide : 0;
	let most = 0;
	for (const [x, z] of points(body, 0.4)) most = Math.max(most, own(x, z));
	return most || (inside ? d + box.wide : 0);
}
