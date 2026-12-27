// The map's open rails as a net, and the way a train takes through it over the points. Where a
// line lies on the map alone tells a train how it gets from one platform to another.
import type { Pt } from '../../city/geo';

type Edge = readonly [from: number, to: number];
const far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Points that lie closer than ten centimetres are one: there two tracks join. */
const key = (p: Pt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;

export class Net {
	private readonly at: Pt[] = [];
	private readonly next: number[][] = [];
	private readonly ids = new Map<string, number>();

	constructor(lines: readonly (readonly Pt[])[]) {
		for (const line of lines)
			for (let i = 1; i < line.length; i++) {
				const [a, b] = [this.node(line[i - 1]!), this.node(line[i]!)];
				if (a === b) continue;
				this.next[a]!.push(b);
				this.next[b]!.push(a);
			}
	}

	private node(p: Pt): number {
		const known = this.ids.get(key(p));
		if (known !== undefined) return known;
		const id = this.at.push(p) - 1;
		this.next.push([]);
		this.ids.set(key(p), id);
		return id;
	}

	/** The piece of rail nearest to a place, and the place on it. */
	private nearest(p: Pt): { edge: Edge; on: Pt } {
		let best = { edge: [0, 0] as Edge, on: p, off: Infinity };
		this.next.forEach((list, a) => {
			for (const b of list) {
				const [q, r] = [this.at[a]!, this.at[b]!];
				const [dx, dz] = [r[0] - q[0], r[1] - q[1]];
				const t = ((p[0] - q[0]) * dx + (p[1] - q[1]) * dz) / (dx * dx + dz * dz);
				const u = Math.min(Math.max(t, 0), 1);
				const on: Pt = [q[0] + dx * u, q[1] + dz * u];
				const off = far(on, p);
				if (off < best.off) best = { edge: [a, b], on, off };
			}
		});
		return best;
	}

	/** Whether a train can run on from one piece to the next: no wheel turns a sharp corner. */
	private runs(a: number, b: number, c: number): boolean {
		const [p, q, r] = [this.at[a]!, this.at[b]!, this.at[c]!];
		const [ux, uz, vx, vz] = [q[0] - p[0], q[1] - p[1], r[0] - q[0], r[1] - q[1]];
		return (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz)) > 0.9;
	}

	/** The shortest way past all these places without ever turning round, or null. */
	way(places: readonly Pt[]): Pt[] | null {
		const spots = places.map((p) => this.nearest(p));
		const [a, b] = spots[0]!.edge;
		let heads: Edge[] = [
			[a, b],
			[b, a]
		];
		const out: Pt[] = [spots[0]!.on];
		for (const { edge, on } of spots.slice(1)) {
			const found = this.seek(heads, edge);
			if (!found) return null;
			out.push(...found.nodes.map((n) => this.at[n]!), on);
			heads = [found.last];
		}
		return out.filter((p, i) => !i || far(p, out[i - 1]!) > 0.05);
	}

	private seek(from: readonly Edge[], [p, q]: Edge): { nodes: number[]; last: Edge } | null {
		type State = { a: number; b: number; cost: number; back?: State };
		const open: State[] = from.map(([a, b]) => ({ a, b, cost: 0 }));
		const done = new Set<string>();
		while (open.length) {
			let k = 0;
			open.forEach((s, i) => {
				if (s.cost < open[k]!.cost) k = i;
			});
			const now = open.splice(k, 1)[0]!;
			if (done.has(`${now.a}>${now.b}`)) continue;
			done.add(`${now.a}>${now.b}`);
			if ((now.a === p && now.b === q) || (now.a === q && now.b === p)) {
				const nodes: number[] = [];
				for (let s = now.back; s; s = s.back) nodes.push(s.b);
				return { nodes: nodes.reverse(), last: [now.a, now.b] };
			}
			for (const c of this.next[now.b]!)
				if (c !== now.a && this.runs(now.a, now.b, c))
					open.push({
						a: now.b,
						b: c,
						cost: now.cost + far(this.at[now.b]!, this.at[c]!),
						back: now
					});
		}
		return null;
	}

	/** Where rails end: at the rim of the map, at a buffer, or at the mouth of a tunnel. */
	ends(): Pt[] {
		return this.at.filter((_, i) => new Set(this.next[i]).size === 1);
	}
}
