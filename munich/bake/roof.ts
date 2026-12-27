// Pitched roofs over any footprint. Every edge that slopes walks inwards at its own speed, edges
// against a neighbour (or a gable) stand still, and the ground an edge sweeps is its roof plane.
// Between two events (an edge shrinks to nothing, a corner runs into another edge) the picture only
// scales, so jumping from event to event gives whole planes with one exact pitch each: no stairs.
import earcut from 'earcut';
import { boundsOf, combine, MM, triangulate, type Path, type Paths } from './clip';

export type Line = { nx: number; ny: number; c: number; speed: number };
/** Triangles facing out. `reach` is how far the highest point lies from the eaves, in plan. */
export type Roof = { xz: number[]; h: number[]; index: number[]; top: number; reach: number };
/**
 * `slope` is the rise per metre inwards. `bends` are distances where the pitch changes, with the
 * slope from there on: a mansard has one, a dome several. `eaves` is how far the roof hangs over.
 */
export type RoofPlan = {
	slope: number;
	maxHeight: number;
	eaves?: number;
	bends?: { at: number; slope: number }[];
};

type Spot = [x: number, y: number, d: number];
type Face = { line: Line; left: Spot[]; right: Spot[] };
type Node = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	/** The edge from this corner to the next one, and the plane it draws. */
	line: Line;
	face: Face;
	prev: Node;
	next: Node;
};

const TINY = 1e-7;

/** The inward normal form of each edge of counter-clockwise outers and clockwise holes, in metres. */
export function linesOf(rings: Paths, speeds: number[][]): Line[] {
	return rings.flatMap((ring, r) =>
		ring.map((a, i): Line => {
			const b = ring[(i + 1) % ring.length]!;
			const len = Math.hypot(b.X - a.X, b.Y - a.Y) || 1;
			const nx = -(b.Y - a.Y) / len;
			const ny = (b.X - a.X) / len;
			return { nx, ny, c: (nx * a.X + ny * a.Y) / MM, speed: speeds[r]![i]! };
		})
	);
}

/** The outline on its way inwards. */
class Wave {
	readonly nodes = new Set<Node>();
	readonly done: Face[] = [];

	constructor(
		rings: Paths,
		speeds: number[][],
		public d: number
	) {
		const lines = linesOf(rings, speeds);
		let at = 0;
		for (const ring of rings) {
			const list = ring.map((p): Node => {
				const line = lines[at++]!;
				const face = { line, left: [], right: [] };
				return { x: p.X / MM, y: p.Y / MM, vx: 0, vy: 0, line, face } as unknown as Node;
			});
			list.forEach((n, i) => {
				n.next = list[(i + 1) % list.length]!;
				n.prev = list[(i + list.length - 1) % list.length]!;
				this.nodes.add(n);
			});
			for (const n of list) {
				steer(n);
				n.x += n.vx * this.d;
				n.y += n.vy * this.d;
			}
		}
		this.open();
	}

	/** Pushed out by the eaves every edge is as long as it should be, and no sharp corner is far out. */
	get sound(): boolean {
		const far = Math.min(3.2, 1.4 / Math.abs(this.d));
		return [...this.nodes].every((n) => lengthOf(n) > 0.05 && Math.hypot(n.vx, n.vy) < far);
	}

	/** Starts a new plane on every edge, here. */
	open(): void {
		for (const n of this.nodes)
			n.face = { line: n.line, left: [this.spot(n)], right: [this.spot(n.next)] };
	}

	/** Ends every plane here, at the top or where the pitch changes. */
	close(): void {
		for (const n of this.nodes) this.end(n.face, this.spot(n), this.spot(n.next));
	}

	/** Walks on to `until` or until nothing is left; false when it lost its way. */
	run(until: number): boolean {
		for (let left = this.nodes.size * 12 + 60; this.nodes.size; left--) {
			if (!left) return false;
			const event = this.nextEvent();
			const step = Math.max(Math.min(event?.t ?? Infinity, until - this.d), 0);
			if (!Number.isFinite(step)) return false;
			for (const n of this.nodes) {
				n.x += n.vx * step;
				n.y += n.vy * step;
			}
			this.d += step;
			if (!event || event.t > step + TINY) return true;
			if (event.edge) this.split(event.node, event.edge);
			else this.collapse(event.node, event.to);
		}
		return true;
	}

	rings(): [number, number][][] {
		const seen = new Set<Node>();
		const out: [number, number][][] = [];
		for (const start of this.nodes) {
			if (seen.has(start)) continue;
			const ring: [number, number][] = [];
			for (let n = start; !seen.has(n); n = n.next) {
				seen.add(n);
				ring.push([n.x, n.y]);
			}
			out.push(ring);
		}
		return out;
	}

	private spot = (n: { x: number; y: number }): Spot => [n.x, n.y, this.d];

	private end(face: Face, left: Spot, right: Spot): void {
		face.left.push(left);
		face.right.push(right);
		this.done.push(face);
	}

	private nextEvent() {
		let best: { t: number; node: Node; edge?: Node; to?: Node } | undefined;
		for (const node of this.nodes) {
			const len = lengthOf(node);
			const rate = -(
				(node.next.vx - node.vx) * node.line.ny -
				(node.next.vy - node.vy) * node.line.nx
			);
			const t = len < 1e-5 ? 0 : rate > 1e-9 ? len / rate : Infinity;
			if (!best || t < best.t) if (t < Infinity) best = { t, node };
			// Two edges back to back enclose nothing: the ridge runs to the nearer of their ends.
			if (opposed(node)) {
				const ahead = lengthOf(node) < lengthOf(node.prev);
				return ahead ? { t: 0, node, to: node.next } : { t: 0, node: node.prev, to: node.prev };
			}
		}
		for (const node of this.nodes) {
			if (!reflex(node)) continue;
			for (const edge of this.nodes) {
				const t = this.hit(node, edge);
				if (t !== null && (!best || t < best.t - 1e-9)) best = { t, node, edge };
			}
		}
		return best;
	}

	/** When a corner that points inwards runs into an edge, or null. */
	private hit(v: Node, e: Node): number | null {
		if (e === v || e.next === v || e === v.next || e.next === v.prev.next) return null;
		const { nx, ny, c, speed } = e.line;
		const closing = speed - (nx * v.vx + ny * v.vy);
		const gap = nx * v.x + ny * v.y - c - speed * this.d;
		if (closing < 1e-9 || gap < -1e-4) return null;
		const t = Math.max(gap / closing, 0);
		const along = (n: Node) =>
			(v.x + v.vx * t - n.x - n.vx * t) * ny - (v.y + v.vy * t - n.y - n.vy * t) * nx;
		return along(e) > -1e-5 && along(e.next) < 1e-5 ? t : null;
	}

	/** An edge has shrunk to a point: its plane is complete. */
	private collapse(a: Node, to?: Node): void {
		const b = a.next;
		const { prev } = a;
		const at = to ? { x: to.x, y: to.y } : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
		this.end(a.face, this.spot(at), this.spot(at));
		prev.face.right.push(this.spot(at));
		b.face.left.push(this.spot(at));
		Object.assign(b, at);
		this.nodes.delete(a);
		b.prev = prev;
		prev.next = b;
		this.settle(b);
	}

	/** A corner has run into an edge: the outline falls into two, or a hole opens into it. */
	private split(v: Node, e: Node): void {
		const at = this.spot(v);
		const far = e.next;
		const { prev } = v;
		const ends = [this.spot(e), this.spot(far)] as const;
		e.face.left.push(ends[0], at);
		this.end(e.face, at, ends[1]);
		e.face = { line: e.line, left: [ends[0]], right: [at] };
		prev.face.right.push(at);
		v.face.left.push(at);
		const face: Face = { line: e.line, left: [at], right: [ends[1]] };
		const twin: Node = { ...v, line: e.line, face, prev, next: far };
		prev.next = twin;
		far.prev = twin;
		v.prev = e;
		e.next = v;
		this.nodes.add(twin);
		this.settle(twin);
		if (this.nodes.has(v)) this.settle(v);
	}

	private settle(n: Node): void {
		if (n.next !== n.prev && n.next !== n) {
			steer(n);
			return;
		}
		// Two edges left: they met in the ridge.
		for (const m of new Set([n, n.next])) {
			this.end(m.face, this.spot(m), this.spot(m.next));
			this.nodes.delete(m);
		}
	}
}

/** Length of the edge that starts here, less than zero once it is turned inside out. */
const lengthOf = (n: Node) => (n.next.x - n.x) * n.line.ny - (n.next.y - n.y) * n.line.nx;
const cross = (n: Node) => n.prev.line.nx * n.line.ny - n.prev.line.ny * n.line.nx;
const facing = (n: Node) => n.prev.line.nx * n.line.nx + n.prev.line.ny * n.line.ny;
const opposed = (n: Node) => Math.abs(cross(n)) < 1e-5 && facing(n) < 0;
const reflex = (n: Node) => cross(n) < -1e-6;

function steer(n: Node): void {
	const a = n.prev.line;
	const b = n.line;
	const det = cross(n);
	if (Math.abs(det) > 1e-5) {
		n.vx = (a.speed * b.ny - b.speed * a.ny) / det;
		n.vy = (a.nx * b.speed - b.nx * a.speed) / det;
	} else {
		const still = facing(n) < 0 ? 0 : 1;
		n.vx = b.nx * b.speed * still;
		n.vy = b.ny * b.speed * still;
	}
}

/** A deck a hand's height below its parapet, when `rim` is above 0. */
export function flatRoof(rings: Paths, rim = 0): Roof {
	const out: Roof = { xz: [], h: [], index: [], top: 0, reach: 0 };
	const inner = rim ? shrunk(rings, 0.3) : [];
	const lay = (paths: Paths, h: number) => {
		const tri = triangulate(paths);
		const base = out.h.length;
		out.xz.push(...tri.xz);
		for (let i = 0; i < tri.xz.length; i += 2) out.h.push(h);
		for (let i = 0; i < tri.index.length; i += 3) facingUp(out, base, tri.index.slice(i, i + 3));
	};
	if (!inner.length) lay(rings, 0);
	else {
		lay(combine('minus', rings, inner), 0);
		lay(inner, -rim);
		for (const ring of inner)
			ring.forEach((a, i) => {
				const b = ring[(i + 1) % ring.length]!;
				const base = out.h.length;
				out.xz.push(a.X / MM, a.Y / MM, b.X / MM, b.Y / MM, b.X / MM, b.Y / MM, a.X / MM, a.Y / MM);
				out.h.push(-rim, -rim, 0, 0);
				out.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
			});
	}
	return out;
}

/** The outline a parapet's width further in; nothing when the building is too thin for one. */
function shrunk(rings: Paths, by: number): Paths {
	const box = boundsOf(rings);
	if (Math.min(box.maxX - box.minX, box.maxZ - box.minZ) < 4 * by) return [];
	const wave = new Wave(
		rings,
		rings.map((r) => r.map(() => 1)),
		0
	);
	if (!wave.run(by) || wave.d < by - TINY) return [];
	const path = (ring: [number, number][]): Path =>
		ring.map(([x, y]) => ({ X: Math.round(x * MM), Y: Math.round(y * MM) }));
	return combine('and', wave.rings().map(path), rings);
}

function facingUp(out: Roof, base: number, [a, b, c]: number[]): void {
	const at = (i: number) => [out.xz[(base + i) * 2]!, out.xz[(base + i) * 2 + 1]!] as const;
	const [p, q, r] = [at(a!), at(b!), at(c!)];
	const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
	out.index.push(base + a!, base + (up < 0 ? c! : b!), base + (up < 0 ? b! : c!));
}

/** The rise at a distance from the eaves, with every bend on the way. */
export function heightAt(plan: RoofPlan, d: number): number {
	let [h, from] = [0, 0];
	let { slope } = plan;
	for (const bend of plan.bends ?? []) {
		if (d <= bend.at) break;
		h += (bend.at - from) * slope;
		from = bend.at;
		slope = bend.slope;
	}
	return h + (d - from) * slope;
}

/** Where the roof is as high as it may be. */
function limit(plan: RoofPlan): number {
	const last = plan.bends?.at(-1);
	if (!last || heightAt(plan, last.at) >= plan.maxHeight) {
		let d = 0;
		while (heightAt(plan, d) < plan.maxHeight - 1e-6 && d < 400) d += 0.01;
		return d;
	}
	return last.at + (plan.maxHeight - heightAt(plan, last.at)) / Math.max(last.slope, 1e-3);
}

function draw(out: Roof, face: Face, plan: RoofPlan): void {
	const { nx, ny, speed } = face.line;
	const spots = [face.left[0]!, ...face.right, ...face.left.slice(1).reverse()].filter(
		(p, i, all) => {
			const q = all[(i + all.length - 1) % all.length]!;
			return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-4;
		}
	);
	if (spots.length < 3) return;
	const base = out.h.length;
	// A plane that stands upright, a gable, has no area in plan: it is cut along its own wall.
	const flat = spots.flatMap(([x, y, d]) => [
		x * ny - y * nx,
		speed ? x * nx + y * ny : heightAt(plan, d)
	]);
	for (const [x, y, d] of spots) {
		out.xz.push(x, y);
		out.h.push(heightAt(plan, d));
	}
	const cut = earcut(flat);
	for (let i = 0; i < cut.length; i += 3) {
		const [a, b, c] = cut.slice(i, i + 3) as [number, number, number];
		const turn =
			(flat[b * 2]! - flat[a * 2]!) * (flat[c * 2 + 1]! - flat[a * 2 + 1]!) -
			(flat[c * 2]! - flat[a * 2]!) * (flat[b * 2 + 1]! - flat[a * 2 + 1]!);
		if (Math.abs(turn) < 1e-6) continue;
		out.index.push(base + a, base + (turn < 0 ? b : c), base + (turn < 0 ? c : b));
	}
}

/**
 * The corner of two walls that are almost parallel, one with a gable and one without, can run off
 * for kilometres before anything stops it. Such a house gets a roof that slopes on every side.
 */
export function pitchedRoof(rings: Paths, speeds: number[][], plan: RoofPlan): Roof {
	const roof = raise(rings, speeds, plan);
	if (stays(roof, rings)) return roof;
	const all = rings.map((ring) => ring.map(() => 1));
	const hipped = raise(rings, all, plan);
	return stays(hipped, rings) ? hipped : flatRoof(rings);
}

/** Whether every point of a roof lies in the box around its house, or at most two metres outside. */
function stays({ xz }: Roof, rings: Paths): boolean {
	const { minX, maxX, minZ, maxZ } = boundsOf(rings);
	const low = [minX - 2, minZ - 2];
	const high = [maxX + 2, maxZ + 2];
	return xz.every((v, i) => v > low[i % 2]! && v < high[i % 2]!);
}

function raise(rings: Paths, speeds: number[][], plan: RoofPlan): Roof {
	const out: Roof = { xz: [], h: [], index: [], top: 0, reach: 0 };
	let wave = new Wave(rings, speeds, -(plan.eaves ?? 0));
	if (!wave.sound) wave = new Wave(rings, speeds, 0);
	const last = limit(plan);
	for (const stop of [...(plan.bends ?? []).map((b) => b.at), last]) {
		if (stop > last) continue;
		if (!wave.run(stop)) return flatRoof(rings);
		wave.close();
		wave.open();
	}
	for (const face of wave.done) draw(out, face, plan);
	out.reach = wave.d;
	out.top = heightAt(plan, wave.d);
	const lid = wave
		.rings()
		.map((ring): Path => ring.map(([x, y]) => ({ X: Math.round(x * MM), Y: Math.round(y * MM) })));
	if (!lid.length) return out;
	const tri = triangulate(lid);
	const at = out.h.length;
	out.xz.push(...tri.xz);
	for (let i = 0; i < tri.xz.length; i += 2) out.h.push(out.top);
	for (let i = 0; i < tri.index.length; i += 3) facingUp(out, at, tri.index.slice(i, i + 3));
	return out;
}
