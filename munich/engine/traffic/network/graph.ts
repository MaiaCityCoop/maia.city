// The road graph: stretches of street between the places where they meet, and junctions as groups of
// such places, because a crossing of two wide streets is mapped as four nodes and driven as one.
import type { Pt } from '../../../city/geo';
import { pause } from '../../render/queue';
import { cut, dist, lengthOf, nearest, reversed, smooth } from './line';
import { clip, type Inside, keyOf, RANK, type Street } from './streets';

export type Edge = {
	id: number;
	kind: string;
	name: string;
	width: number;
	oneway: boolean;
	contra?: boolean;
	rank: number;
	line: Pt[];
	/** Nodes at the start and the end of the line. */
	from: string;
	to: string;
	/** Metres left free for the junction at the start and the end. */
	trim: [number, number];
	signals: Pt[];
};
export type Junction = { id: number; nodes: Set<string>; signalled: boolean; centre: Pt };
export type Graph = {
	edges: Edge[];
	/** The stretches that lie inside a junction. */
	inner: Edge[];
	junctions: Junction[];
	at: Map<string, Junction>;
};

const drivable = (s: Street) => s.kind in RANK;

/** Cuts streets at every shared point, and at traffic lights in the middle of a block. */
function pieces(streets: Street[], signals: Pt[], inside?: Inside): Edge[] {
	const uses = new Map<string, number>();
	const parts = streets
		.filter(drivable)
		.flatMap((s) => clip(s.line, inside).map((line) => ({ ...s, line })));
	for (const { line } of parts)
		line.forEach((p, i) => {
			const end = i === 0 || i === line.length - 1;
			uses.set(keyOf(p), (uses.get(keyOf(p)) ?? 0) + (end ? 1 : 2));
		});
	const lights = new Set(signals.map(keyOf));
	const meets = (p: Pt) => uses.get(keyOf(p))! >= 3;
	const out: Edge[] = [];
	for (const s of parts) {
		let now: Pt[] = [s.line[0]!];
		for (let i = 1; i < s.line.length; i++) {
			const p = s.line[i]!;
			now.push(p);
			if (i < s.line.length - 1 && !meets(p)) continue;
			if (lengthOf(now) > 0.05)
				out.push({
					id: out.length,
					kind: s.kind,
					name: s.name,
					width: s.width,
					oneway: s.oneway,
					contra: s.contra,
					rank: RANK[s.kind]!,
					line: now,
					from: keyOf(now[0]!),
					to: keyOf(p),
					trim: [0, 0],
					signals: now.filter((q) => lights.has(keyOf(q)))
				});
			now = [p];
		}
	}
	return out;
}

function ends(edges: Edge[]): Map<string, Edge[]> {
	const at = new Map<string, Edge[]>();
	for (const e of edges) for (const n of [e.from, e.to]) at.set(n, [...(at.get(n) ?? []), e]);
	return at;
}

const alike = (a: Edge, b: Edge) =>
	a.oneway === b.oneway &&
	a.contra === b.contra &&
	Math.abs(a.width - b.width) < 1.2 &&
	a.kind === b.kind;

/** Joins two stretches into one where nothing else meets them. */
function chain(edges: Edge[]): Edge[] {
	const alive = new Set(edges);
	const at = ends(edges);
	for (const [node, here] of at) {
		if (here.length !== 2) continue;
		const [a, b] = here as [Edge, Edge];
		if (a === b || !alike(a, b)) continue;
		if (a.oneway && !((a.to === node && b.from === node) || (b.to === node && a.from === node)))
			continue;
		const [first, second] =
			a.to === node && (a.oneway || b.from === node || b.to === node) ? [a, b] : [b, a];
		const one = first.to === node ? first.line : reversed(first.line);
		const two = second.from === node ? second.line : reversed(second.line);
		const from = first.to === node ? first.from : first.to;
		const to = second.from === node ? second.to : second.from;
		const longer = lengthOf(one) > lengthOf(two) ? first : second;
		const joined: Edge = {
			...longer,
			line: [...one, ...two.slice(1)],
			from,
			to,
			signals: [...first.signals, ...second.signals]
		};
		for (const old of [a, b]) alive.delete(old);
		alive.add(joined);
		for (const n of [from, to])
			at.set(
				n,
				at.get(n)!.map((e) => (e === a || e === b ? joined : e))
			);
		at.set(node, []);
	}
	return [...alive];
}

/** A light far from every junction guards a crossing for people: a junction of its own. */
function splitAtLights(edges: Edge[]): Edge[] {
	return edges.flatMap((e) => {
		const total = lengthOf(e.line);
		const mid = e.signals.map((p) => nearest(e.line, p).at).filter((s) => s > 34 && total - s > 34);
		if (!mid.length) return [e];
		const cuts = [
			0,
			...mid.sort((a, b) => a - b).filter((s, i, all) => !i || s - all[i - 1]! > 30),
			total
		];
		return cuts.slice(1).map((to, i): Edge => {
			const line = cut(e.line, cuts[i]!, to);
			const last = i === cuts.length - 2;
			return {
				...e,
				line,
				from: i ? `${keyOf(line[0]!)}` : e.from,
				to: last ? e.to : `${keyOf(line.at(-1)!)}`,
				signals: e.signals.filter((p) => nearest(line, p).d < 0.05)
			};
		});
	});
}

/** How far from a junction two streets are clear of each other. */
function clearance(e: Edge, atStart: boolean, others: { edge: Edge; atStart: boolean }[]): number {
	const mine = atStart ? e.line : reversed(e.line);
	const total = lengthOf(e.line);
	let need = 0;
	for (const o of others) {
		const line = o.atStart ? o.edge.line : reversed(o.edge.line);
		const near = cut(line, 0, Math.min(lengthOf(line), 45));
		const gap = Math.min((e.width + o.edge.width) / 2, 9.5) + 0.6;
		let s = 0;
		for (; s < Math.min(total, 30); s += 1) {
			const p = cut(mine, s, s + 0.01)[0]!;
			if (nearest(near, p).d > gap) break;
		}
		need = Math.max(need, s);
	}
	return need;
}

function group(edges: Edge[], join: Map<string, string>): Map<string, Junction> {
	const root = (n: string): string => {
		const up = join.get(n);
		return up === undefined || up === n ? n : root(up);
	};
	const at = new Map<string, Junction>();
	const byRoot = new Map<string, Junction>();
	for (const e of edges)
		for (const [n, p] of [
			[e.from, e.line[0]!],
			[e.to, e.line.at(-1)!]
		] as [string, Pt][]) {
			const r = root(n);
			let j = byRoot.get(r);
			if (!j)
				byRoot.set(r, (j = { id: byRoot.size, nodes: new Set(), signalled: false, centre: p }));
			j.nodes.add(n);
			at.set(n, j);
		}
	return at;
}

/** Joins nodes until every stretch between two junctions is long enough to stand on. */
function* cluster(edges: Edge[]): Generator<void, Map<string, Junction>> {
	const join = new Map<string, string>();
	const root = (n: string): string => (join.has(n) && join.get(n) !== n ? root(join.get(n)!) : n);
	for (let round = 0; round < 6; round++) {
		const at = group(edges, join);
		const outer = edges.filter((e) => at.get(e.from) !== at.get(e.to));
		const sides = new Map<Junction, { edge: Edge; atStart: boolean }[]>();
		for (const edge of outer)
			for (const atStart of [true, false]) {
				const j = at.get(atStart ? edge.from : edge.to)!;
				sides.set(j, [...(sides.get(j) ?? []), { edge, atStart }]);
			}
		let merged = 0;
		for (const [, list] of sides) {
			yield;
			for (const s of list) {
				const others = list.filter((o) => o.edge !== s.edge);
				s.edge.trim[s.atStart ? 0 : 1] = others.length
					? clearance(s.edge, s.atStart, others) + 1
					: 0;
			}
		}
		for (const e of outer) {
			const total = lengthOf(e.line);
			if (total > Math.max(e.trim[0] + e.trim[1] + 13.5, 18)) continue;
			join.set(root(e.from), root(e.to));
			merged++;
		}
		if (!merged) return at;
	}
	return group(edges, join);
}

export function* buildGraph(
	streets: Street[],
	signals: Pt[],
	inside?: Inside
): Generator<void, Graph> {
	const chained = chain(yield* pause(pieces(streets, signals, inside)));
	yield;
	const cutUp = splitAtLights(chained).map((e) => ({
		...e,
		trim: [0, 0] as [number, number]
	}));
	yield;
	const at = yield* cluster(cutUp);
	const junctions = [...new Set(at.values())];
	junctions.forEach((j, i) => (j.id = i));
	const edges = cutUp
		.filter((e) => at.get(e.from) !== at.get(e.to))
		.map((e, id) => ({ ...e, id, line: smooth(e.line) }));
	yield;
	for (const [i, j] of junctions.entries()) {
		if (i % 32 === 31) yield;
		const points = [...j.nodes].map((n) => n.split(',').map((v) => Number(v) / 100) as Pt);
		j.centre = [0, 1].map((k) => points.reduce((s, p) => s + p[k]!, 0) / points.length) as Pt;
		j.signalled = signals.some(
			(s) => [...j.nodes].some((n) => n === keyOf(s)) || points.some((p) => dist(p, s) < 24)
		);
	}
	const inner = cutUp.filter((e) => at.get(e.from) === at.get(e.to));
	return { edges, inner, junctions, at };
}
