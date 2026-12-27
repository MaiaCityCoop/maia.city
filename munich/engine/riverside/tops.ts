// The top of a bridge: its strips of paving from railing to railing with the kerbs between them,
// lane lines, and the rails of the trams exactly where the map's trams run.
import { BufferAttribute, BufferGeometry } from 'three';
import type { Pt } from '../../city/geo';
import { GAUGE, GROOVE, KERB, RAIL_HEAD } from '../ground/kinds';
import { type Laid, onMapAt } from './decks';
import { type Paving, pavingOf } from './paving';

/** A strip reaches from where the last one ended to `to`, in metres right of the middle. */
export type Strip = { to: number; kind: Paving; low?: boolean };
export type Line = {
	at: number;
	wide: number;
	/** Metres painted and left out; a full line without it. */
	dash?: [number, number];
	kind?: Paving;
};
export type Section = {
	/** Left edge of the first strip. */
	left: number;
	strips: readonly Strip[];
	lines?: readonly Line[];
};
/** A lamp that lights the deck: metres along, right of the middle, over the pavement, strength. */
export type Light = [along: number, across: number, high: number, power: number];

/** Metres between two rows of corners along a bridge; light and slopes bend no finer. */
const STEP = 2.5;
/** A hair over the ground's street, which goes on below where a bridge crosses land. */
const OVER = 0.012;

class Sheet {
	private pos: number[] = [];
	private nor: number[] = [];
	private run: number[] = [];
	private index: number[] = [];
	constructor(
		private readonly laid: Laid,
		private readonly lights: readonly Light[]
	) {}

	private lit(along: number, across: number): number {
		let sum = 0;
		for (const [s, v, high, power] of this.lights) {
			const d = (s - along) ** 2 + (v - across) ** 2 + high * high;
			// A lamp's share of a flat floor falls with the fourth power of the way.
			if (d < 900) sum += (power * high * high * high) / (d * Math.sqrt(d));
		}
		return Math.min(sum, 1.4);
	}

	corner(along: number, across: number, lift: number, kind: Paving, way: number): number {
		const [x, z] = onMapAt(this.laid.deck, along, across);
		const y = this.laid.level(along, across) + lift;
		this.pos.push(x, y, z);
		if (way) {
			const [nx, nz] = onMapAt({ ...this.laid.deck, from: [0, 0], to: this.way() }, 0, way);
			this.nor.push(nx, 0, nz);
		} else this.nor.push(0, 1, 0);
		this.run.push(along, way ? lift : across, pavingOf(kind), this.lit(along, across));
		return this.pos.length / 3 - 1;
	}
	private way(): Pt {
		const { from, to } = this.laid.deck;
		return [to[0] - from[0], to[1] - from[1]];
	}

	quad(a: number, b: number, c: number, d: number): void {
		this.index.push(a, b, c, a, c, d);
	}

	/** A strip lying flat, its two sides told as functions of the way along. */
	band(
		[from, to]: readonly [number, number],
		left: (s: number) => number,
		right: (s: number) => number,
		lift: number,
		kind: Paving
	): void {
		const n = Math.max(Math.ceil((to - from) / STEP), 1);
		let last: number[] = [];
		for (let i = 0; i <= n; i++) {
			const s = from + ((to - from) * i) / n;
			const [l, r] = [left(s), right(s)];
			const m = Math.max(Math.ceil((r - l) / 2.2), 1);
			const row = Array.from({ length: m + 1 }, (_, k) =>
				this.corner(s, l + ((r - l) * k) / m, lift, kind, 0)
			);
			if (last.length === row.length)
				for (let k = 0; k < m; k++) this.quad(last[k]!, last[k + 1]!, row[k + 1]!, row[k]!);
			last = row;
		}
	}

	/** The upright face of a kerb that looks to the right (1) or to the left (-1). */
	face(long: number, across: number, low: number, high: number, way: 1 | -1): void {
		const n = Math.ceil(long / STEP);
		let last: [number, number] | null = null;
		for (let i = 0; i <= n; i++) {
			const s = (long * i) / n;
			const row: [number, number] = [
				this.corner(s, across, low, 'kerb', way),
				this.corner(s, across, high, 'kerb', way)
			];
			if (last && way > 0) this.quad(last[0], row[0], row[1], last[1]);
			if (last && way < 0) this.quad(row[0], last[0], last[1], row[1]);
			last = row;
		}
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
		g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
		g.setAttribute('aRun', new BufferAttribute(new Float32Array(this.run), 4));
		g.setIndex(this.index);
		g.computeBoundingSphere();
		return g;
	}
}

/** Pieces of one track that follow each other, joined into the line that crosses the deck. */
export function crossing(laid: Laid, lines: readonly (readonly Pt[])[]): ((s: number) => number)[] {
	const { long, deck } = laid;
	const near = lines
		.map((l) => l.map(([x, z]): Pt => [laid.along(x, z), laid.across(x, z)]))
		.map((l) =>
			l.filter(([s], i) => {
				const side = [l[i - 1]?.[0] ?? s, s, l[i + 1]?.[0] ?? s];
				return Math.max(...side) > -30 && Math.min(...side) < long + 30;
			})
		)
		.filter(
			(l) =>
				l.length > 1 && l.some(([s, v]) => s > -5 && s < long + 5 && Math.abs(v) < deck.wide / 2)
		)
		.map((l) => (l[0]![0] < l.at(-1)![0] ? l : [...l].reverse()));
	const out: Pt[][] = [];
	for (let open = near; open.length; ) {
		let line = open[0]!;
		open = open.slice(1);
		for (let more = true; more; ) {
			more = false;
			const next = open.find((l) => {
				const [end, start] = [line.at(-1)!, line[0]!];
				const close = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3;
				return close(end, l[0]!) || close(start, l.at(-1)!);
			});
			if (!next) break;
			open = open.filter((l) => l !== next);
			line = line[0]![0] < next[0]![0] ? [...line, ...next.slice(1)] : [...next, ...line.slice(1)];
			more = true;
		}
		out.push(line);
	}
	return out
		.filter((l) => l[0]![0] <= 1 && l.at(-1)![0] >= long - 1)
		.map((l) => (s: number) => {
			let i = 1;
			while (i < l.length - 1 && l[i]![0] < s) i++;
			const [a, b] = [l[i - 1]!, l[i]!];
			return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0] || 1);
		});
}

export function topOf(
	laid: Laid,
	{ left, strips, lines = [] }: Section,
	tracks: readonly ((s: number) => number)[],
	lights: readonly Light[]
): BufferGeometry {
	const sheet = new Sheet(laid, lights);
	const { long } = laid;
	const whole = [0, long] as const;
	let from = left;
	let low = false;
	const level = (sunk: boolean) => (sunk ? -KERB : 0) + OVER;
	strips.forEach((strip, i) => {
		const sunk = !!strip.low;
		if (i && sunk !== low) sheet.face(long, from, level(true), level(false), sunk ? 1 : -1);
		const [a, b] = [from, strip.to];
		sheet.band(
			whole,
			() => a,
			() => b,
			level(sunk),
			strip.kind
		);
		from = b;
		low = sunk;
	});
	const road = level(true);
	for (const { at, wide, dash, kind = 'paint' } of lines) {
		const [on, off] = dash ?? [long, 0];
		for (let s = dash ? off / 2 : 0; s < long - 0.1; s += on + off)
			sheet.band(
				[s, Math.min(s + on, long)],
				() => at - wide / 2,
				() => at + wide / 2,
				road + 0.004,
				kind
			);
	}
	for (const track of tracks)
		for (const side of [-1, 1]) {
			const rail = (off: number, half: number, lift: number, kind: Paving) =>
				sheet.band(
					whole,
					(s) => track(s) + side * off - half,
					(s) => track(s) + side * off + half,
					road + lift,
					kind
				);
			rail((GAUGE + RAIL_HEAD) / 2, RAIL_HEAD / 2, 0.006, 'steel');
			rail((GAUGE - GROOVE) / 2, GROOVE / 2, 0.005, 'groove');
		}
	return sheet.geometry();
}
