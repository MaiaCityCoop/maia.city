// The way round the lake, found on the map's own paths: from corner to corner by the shortest way
// over what is mapped, made smooth, and closed. Joggers and walkers go round it in both senses.
import type { Loop, Ways } from '../../../people/loops';

type Pt = readonly [number, number];
type Path = { line: readonly Pt[]; kind: string; levels: readonly (readonly number[])[] };

const key = (p: Pt) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
/** Ways nobody walks if there is another. */
const DEAR: Record<string, number> = { trunk: 9, service: 1.6, residential: 2, cycleway: 2.4 };

type Node = { at: Pt; to: { node: Node; cost: number }[]; far: number; from: Node | null };

function graphOf(paths: readonly Path[]): Node[] {
	const nodes = new Map<string, Node>();
	const node = (at: Pt): Node => {
		const k = key(at);
		let n = nodes.get(k);
		if (!n) nodes.set(k, (n = { at, to: [], far: Infinity, from: null }));
		return n;
	};
	for (const { line, kind } of paths)
		for (let i = 1; i < line.length; i++) {
			const [a, b] = [node(line[i - 1]!), node(line[i]!)];
			if (a === b) continue;
			const cost = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) * (DEAR[kind] ?? 1);
			a.to.push({ node: b, cost });
			b.to.push({ node: a, cost });
		}
	return [...nodes.values()];
}

const nearest = (nodes: readonly Node[], [x, z]: Pt): Node => {
	let best = nodes[0]!;
	const far = (n: Node) => Math.hypot(n.at[0] - x, n.at[1] - z);
	for (const n of nodes) if (far(n) < far(best)) best = n;
	return best;
};

/** The shortest way between two corners of the net. */
function between(nodes: readonly Node[], a: Node, b: Node): Pt[] {
	for (const n of nodes) {
		n.far = Infinity;
		n.from = null;
	}
	a.far = 0;
	const open = new Set([a]);
	while (open.size) {
		let now: Node | null = null;
		for (const n of open) if (!now || n.far < now.far) now = n;
		open.delete(now!);
		if (now === b) break;
		for (const { node, cost } of now!.to) {
			const far = now!.far + cost;
			if (far >= node.far) continue;
			node.far = far;
			node.from = now;
			open.add(node);
		}
	}
	const out: Pt[] = [];
	for (let n: Node | null = b; n; n = n.from) out.push(n.at);
	return out.reverse();
}

/** Closed: the last point is not the first again. */
export function roundOf(paths: readonly Path[], corners: readonly Pt[]): Pt[] {
	const nodes = graphOf(paths);
	const stops = corners.map((c) => nearest(nodes, c));
	const out: Pt[] = [];
	stops.forEach((stop, i) => {
		out.push(...between(nodes, stop, stops[(i + 1) % stops.length]!).slice(0, -1));
	});
	return out;
}

/** Even steps along a closed line, its corners rounded off. */
export function smoothRound(line: readonly Pt[], step: number): Pt[] {
	const far = [0];
	line.forEach((p, i) => {
		const q = line[(i + 1) % line.length]!;
		far.push(far[i]! + Math.hypot(q[0] - p[0], q[1] - p[1]));
	});
	const long = far[line.length]!;
	const count = Math.round(long / step);
	const even = (n: number): Pt => {
		const s = ((((n / count) % 1) + 1) % 1) * long;
		let i = 0;
		while (far[i + 1]! < s) i++;
		const t = (s - far[i]!) / (far[i + 1]! - far[i]! || 1);
		const [a, b] = [line[i]!, line[(i + 1) % line.length]!];
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
	};
	let out = Array.from({ length: count }, (_, n) => even(n));
	for (let pass = 0; pass < 6; pass++)
		out = out.map((p, i) => {
			const [a, b] = [out[(i + count - 1) % count]!, out[(i + 1) % count]!];
			return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4] as const;
		});
	return out;
}

export type Lane = { name: string; pace: number };
/** One round as ways the people's shader reads: every lane its own pace, those 'back' the other way. */
export function waysOf(
	round: readonly Pt[],
	lanes: readonly Lane[],
	height: (x: number, z: number) => number
): Ways {
	const at: number[] = [];
	const n = round.length;
	const loops: Loop[] = [];
	const xs = round.map((p) => p[0]);
	const zs = round.map((p) => p[1]);
	const box = {
		...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
		...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
	};
	const long = round.reduce((sum, p, i) => {
		const q = round[(i + 1) % n]!;
		return sum + Math.hypot(q[0] - p[0], q[1] - p[1]);
	}, 0);
	const heights = round.map(([x, z]) => height(x, z));
	for (const back of [false, true]) {
		for (let i = 0; i < n; i++) {
			const k = back ? n - 1 - i : i;
			const q = back ? (k + n - 1) % n : (k + 1) % n;
			const [a, b] = [round[k]!, round[q]!];
			at.push(a[0], heights[k]!, a[1], Math.atan2(b[0] - a[0], -(b[1] - a[1])));
		}
	}
	lanes.forEach(({ name, pace }) => {
		const start = name.endsWith('back') ? n : 0;
		loops.push({ start, count: n, step: long / n, pace, place: 'park', name, gates: [], ...box });
	});
	return { at, loops };
}
