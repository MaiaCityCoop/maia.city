// I-113: the memory map's arithmetic, with no drawing in it. Memories are cells and links are
// fibres in 3D: a deterministic force layout, regions found by label propagation and named by
// their most telling word, a turning camera, and picking. brain.graph supplies the data; viewing
// it writes nothing.

export type GNode = {
	id: string;
	kind: string;
	state: 'active' | 'dormant' | 'archived';
	standing: boolean;
	lesson: boolean;
	strength: number;
	stability: number;
	accessibility: number;
	last_accessed: string | null;
	words: string;
};
export type GLink = { s: string; t: string; relation: string; w: number };
export type P3 = [number, number, number];
export type Region = { name: string; center: P3; size: number };

/** A small seeded generator, so the same brain always lands in the same shape. */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const indexOf = (nodes: GNode[]) => new Map(nodes.map((n, i) => [n.id, i]));

/** Edges as index pairs with their weight; links to memories not on the map are dropped. */
export function edges(nodes: GNode[], links: GLink[]): [number, number, number][] {
	const at = indexOf(nodes);
	return links.flatMap((l) => {
		const a = at.get(l.s);
		const b = at.get(l.t);
		return a === undefined || b === undefined || a === b
			? []
			: [[a, b, l.w] as [number, number, number]];
	});
}

/**
 * Linked memories pull together, all push apart, a little gravity holds the whole; the result is
 * centred and scaled to radius 1. Same input, same positions.
 */
export function layout(
	nodes: GNode[],
	links: GLink[],
	iters = nodes.length > 300 ? 80 : 160
): P3[] {
	const rand = seeded(7);
	const p: P3[] = nodes.map(() => [rand() - 0.5, rand() - 0.5, rand() - 0.5]);
	const e = edges(nodes, links);
	const k = 0.5 / Math.cbrt(Math.max(1, nodes.length));
	for (let it = 0; it < iters; it++) {
		const f: P3[] = p.map(() => [0, 0, 0]);
		for (let i = 0; i < p.length; i++)
			for (let j = i + 1; j < p.length; j++) push(p, f, i, j, (k * k) / dist2(p[i], p[j]));
		for (const [a, b, w] of e) push(p, f, a, b, (-Math.sqrt(dist2(p[a], p[b])) * w) / k);
		const step = 0.08 * (1 - it / iters) + 0.002;
		for (let i = 0; i < p.length; i++)
			for (let d = 0; d < 3; d++) p[i][d] += clamp(f[i][d] - 0.02 * p[i][d], -step, step);
	}
	return normalise(p);
}

const dist2 = (a: P3, b: P3) =>
	Math.max(1e-6, (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Adds force s along i-j to i and the opposite to j (s > 0 pushes apart). */
function push(p: P3[], f: P3[], i: number, j: number, s: number) {
	const d = Math.sqrt(dist2(p[i], p[j]));
	for (let k = 0; k < 3; k++) {
		const u = ((p[i][k] - p[j][k]) / d) * s;
		f[i][k] += u;
		f[j][k] -= u;
	}
}

function normalise(p: P3[]): P3[] {
	if (!p.length) return p;
	const c = [0, 1, 2].map((d) => p.reduce((s, q) => s + q[d], 0) / p.length);
	const r = Math.max(1e-6, ...p.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2])));
	return p.map((q) => [(q[0] - c[0]) / r, (q[1] - c[1]) / r, (q[2] - c[2]) / r]);
}

/** Regions: each memory takes the label most of its weighted ties carry, a few rounds over. */
export function clusters(nodes: GNode[], links: GLink[]): number[] {
	const label = nodes.map((_, i) => i);
	const near: [number, number][][] = nodes.map(() => []);
	for (const [a, b, w] of edges(nodes, links)) near[a].push([b, w]), near[b].push([a, w]);
	for (let round = 0; round < 20; round++) {
		let moved = false;
		for (let i = 0; i < nodes.length; i++) {
			const score = new Map<number, number>();
			for (const [j, w] of near[i]) score.set(label[j], (score.get(label[j]) ?? 0) + w);
			const best = [...score].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0];
			if (best && best[0] !== label[i]) (label[i] = best[0]), (moved = true);
		}
		if (!moved) break;
	}
	return label;
}

const STOP = new Set(
	'about after again also been before being could does each from have here into just like more most much must only other over same should some such than that their them then there these they this those through very what when where which while will with would your'.split(
		' '
	)
);
const wordsOf = (s: string) =>
	[...new Set(s.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? [])].filter((w) => !STOP.has(w));

/** Each region of at least minSize memories, named by the word most common in it and rare outside. */
export function regions(nodes: GNode[], label: number[], p: P3[], minSize = 3): Region[] {
	const overall = new Map<string, number>();
	for (const n of nodes)
		for (const w of wordsOf(n.words)) overall.set(w, (overall.get(w) ?? 0) + 1);
	const groups = new Map<number, number[]>();
	label.forEach((l, i) => groups.set(l, [...(groups.get(l) ?? []), i]));
	return [...groups.values()]
		.filter((g) => g.length >= minSize)
		.map((g) => {
			const here = new Map<string, number>();
			for (const i of g)
				for (const w of wordsOf(nodes[i].words)) here.set(w, (here.get(w) ?? 0) + 1);
			const best = [...here]
				.map(([w, c]) => [w, c / (1 + overall.get(w)! - c)] as const)
				.sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0];
			const center = [0, 1, 2].map((d) => g.reduce((s, i) => s + p[i][d], 0) / g.length) as P3;
			return { name: best?.[0] ?? '', center, size: g.length };
		})
		.filter((r) => r.name)
		.sort((a, b) => b.size - a.size);
}

/** Cell radius in pixels at scale 1: strength sets the size. */
export const radius = (n: GNode) => 2 + 6 * clamp(n.strength, 0, 1);
/** Resting brightness: reach (accessibility) sets it; dormant memories glow faintly. */
export const brightness = (n: GNode) =>
	n.state === 'dormant' ? 0.12 : 0.2 + 0.8 * clamp(n.accessibility, 0, 1) ** 1.5;
/** Warmth after a recall: 1 at the moment, halving every 6 hours. */
export function warmth(n: GNode, now = Date.now()) {
	if (!n.last_accessed) return 0;
	const hours = Math.max(0, now - Date.parse(n.last_accessed)) / 3_600_000;
	return 2 ** (-hours / 6);
}

export type Camera = { yaw: number; pitch: number; zoom: number };
export const HOME: Camera = { yaw: 0.35, pitch: 0.18, zoom: 1.6 };

/** Screen position and scale of a point for a camera looking at the centre; null when behind it. */
export function project(q: P3, c: Camera, w: number, h: number): [number, number, number] | null {
	const [cy, sy, cp, sp] = [Math.cos(c.yaw), Math.sin(c.yaw), Math.cos(c.pitch), Math.sin(c.pitch)];
	const x = cy * q[0] + sy * q[2];
	const z1 = -sy * q[0] + cy * q[2];
	const y = cp * q[1] - sp * z1;
	const z = sp * q[1] + cp * z1;
	const depth = 3.2 / c.zoom + z;
	if (depth <= 0.1) return null;
	const s = (Math.min(w, h) * 1.1) / depth;
	return [w / 2 + x * s, h / 2 - y * s, s / (Math.min(w, h) * 0.34)];
}

/** The nearest drawn memory within maxR pixels of (x, y), or -1. */
export function pick(points: ([number, number, number] | null)[], x: number, y: number, maxR = 12) {
	let best = -1;
	let bestD = maxR * maxR;
	points.forEach((q, i) => {
		if (!q) return;
		const d = (q[0] - x) ** 2 + (q[1] - y) ** 2;
		if (d <= bestD) (best = i), (bestD = d);
	});
	return best;
}

/** Turning by a drag of dx, dy pixels; pitch stops short of the poles. */
export const turn = (c: Camera, dx: number, dy: number): Camera => ({
	...c,
	yaw: c.yaw + dx * 0.006,
	pitch: clamp(c.pitch + dy * 0.005, -1.2, 1.2)
});
/** Zooming by a factor, held between a wide view and a close one. */
export const zoomBy = (c: Camera, f: number): Camera => ({ ...c, zoom: clamp(c.zoom * f, 0.5, 4) });
