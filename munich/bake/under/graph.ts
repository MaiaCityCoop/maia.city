// The mapped rails as a graph, and the way a train takes through it from stop to stop.
import type { Pt } from '../../city/geo';
import { linesOfRow, rows } from '../source';

type Edge = { to: number; line: Pt[]; length: number };
type Node = { at: Pt; edges: Edge[] };

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const key = (p: Pt) => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)}`;

/** The rails of these classes as they are in the map; needs the downloaded map. */
export function* mapped(classes: readonly string[]): Generator<Pt[]> {
	for (const row of rows('segment'))
		if (row.subtype === 'rail' && classes.includes(row.class ?? ''))
			yield* linesOfRow(row.geometry);
}

export class Rails {
	private nodes: Node[] = [];
	private ids = new Map<string, number>();

	/** Every mapped point is a node: tracks join wherever they share a point. */
	constructor(lines: Iterable<readonly Pt[]>) {
		for (const line of lines)
			for (let i = 1; i < line.length; i++) this.join(line[i - 1]!, line[i]!);
	}

	private node(p: Pt): number {
		const k = key(p);
		let id = this.ids.get(k);
		if (id === undefined) {
			id = this.nodes.push({ at: p, edges: [] }) - 1;
			this.ids.set(k, id);
		}
		return id;
	}

	private join(a: Pt, b: Pt): void {
		const [i, j] = [this.node(a), this.node(b)];
		if (i === j) return;
		const length = dist(a, b);
		this.nodes[i]!.edges.push({ to: j, line: [a, b], length });
		this.nodes[j]!.edges.push({ to: i, line: [b, a], length });
	}

	/** The edge a stop position lies on, and how far away the rails are from it. */
	nearest(p: Pt): { from: number; to: number; at: Pt; off: number } {
		let best = { from: 0, to: 0, at: p, off: Infinity };
		this.nodes.forEach((n, i) => {
			for (const e of n.edges) {
				const b = this.nodes[e.to]!.at;
				const [dx, dz] = [b[0] - n.at[0], b[1] - n.at[1]];
				const t = ((p[0] - n.at[0]) * dx + (p[1] - n.at[1]) * dz) / (e.length * e.length);
				const u = Math.min(Math.max(t, 0), 1);
				const at: Pt = [n.at[0] + dx * u, n.at[1] + dz * u];
				const off = dist(at, p);
				if (off < best.off) best = { from: i, to: e.to, at, off };
			}
		});
		return best;
	}

	/** The shortest way from one place on the rails to another that never bends sharply. */
	way(from: Pt, to: Pt): Pt[] {
		const [a, b] = [this.nearest(from), this.nearest(to)];
		// A state is an edge, because where a train may go next depends on where it comes from.
		type State = { node: number; from: number; cost: number; back?: State };
		const open: State[] = [a.from, a.to].map((node) => ({
			node,
			from: node === a.from ? a.to : a.from,
			cost: dist(a.at, this.nodes[node]!.at)
		}));
		const done = new Set<string>();
		while (open.length) {
			let k = 0;
			for (let i = 1; i < open.length; i++) if (open[i]!.cost < open[k]!.cost) k = i;
			const now = open.splice(k, 1)[0]!;
			const id = `${now.from}>${now.node}`;
			if (done.has(id)) continue;
			done.add(id);
			const last = now.node === b.to ? b.from : now.node === b.from ? b.to : -1;
			if (last >= 0 && this.straight(now.from, now.node, last)) return this.trace(now, a.at, b.at);
			for (const e of this.nodes[now.node]!.edges)
				if (e.to !== now.from && this.straight(now.from, now.node, e.to))
					open.push({ node: e.to, from: now.node, cost: now.cost + e.length, back: now });
		}
		throw new Error(`no rails lead from ${from} to ${to}`);
	}

	private straight(a: number, b: number, c: number): boolean {
		const [p, q, r] = [this.nodes[a]!.at, this.nodes[b]!.at, this.nodes[c]!.at];
		const [ux, uz, vx, vz] = [q[0] - p[0], q[1] - p[1], r[0] - q[0], r[1] - q[1]];
		return (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz)) > 0.8;
	}

	private trace(end: { node: number; back?: unknown }, first: Pt, last: Pt): Pt[] {
		const out: Pt[] = [last];
		type Step = { node: number; back?: Step };
		for (let s: Step | undefined = end as Step; s; s = s.back) out.push(this.nodes[s.node]!.at);
		out.push(first);
		return out.reverse();
	}

	/** The line carried on past its end along the rails, or straight where they stop. */
	beyond(line: readonly Pt[], metres: number): Pt[] {
		const out: Pt[] = [];
		let [a, b] = [line.at(-2)!, line.at(-1)!];
		const hit = this.nearest(b);
		const heads = (id: number) => {
			const q = this.nodes[id]!.at;
			return (q[0] - b[0]) * (b[0] - a[0]) + (q[1] - b[1]) * (b[1] - a[1]) > 0;
		};
		let node = heads(hit.to) ? hit.to : hit.from;
		let from = node === hit.to ? hit.from : hit.to;
		let left = metres;
		while (left > 0) {
			const q = this.nodes[node]!.at;
			const step = dist(b, q);
			if (step > 0.01) {
				out.push(
					step > left
						? [b[0] + ((q[0] - b[0]) * left) / step, b[1] + ((q[1] - b[1]) * left) / step]
						: q
				);
				left -= step;
				[a, b] = [b, q];
			}
			const next = this.nodes[node]!.edges.filter(
				(e) => e.to !== from && this.straight(from, node, e.to)
			).sort((x, y) => this.bend(from, node, x.to) - this.bend(from, node, y.to))[0];
			if (!next) break;
			[from, node] = [node, next.to];
		}
		return out;
	}

	private bend(a: number, b: number, c: number): number {
		const [p, q, r] = [this.nodes[a]!.at, this.nodes[b]!.at, this.nodes[c]!.at];
		const turn = Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]);
		return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
	}
}
