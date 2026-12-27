// What stands around a house: which stretches of its walls touch another one (no window, no eaves
// there), and which look out on a street rather than a yard.
import { boundsOf, MM, type Path } from './clip';
import type { Shell } from './buildings';
import { linesOfRow, rows } from './source';
import type { Pt } from '../city/geo';
import { openParts } from './streets';

const CELL = 24;

function inside(ring: Path, x: number, y: number): boolean {
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const a = ring[i]!;
		const b = ring[j]!;
		if (a.Y > y !== b.Y > y && x < ((b.X - a.X) * (y - a.Y)) / (b.Y - a.Y) + a.X) hit = !hit;
	}
	return hit;
}

/** A stretch of an edge, up to `end` (0..1 of it), and the neighbour that stands against it. */
export type Run = { end: number; other: Shell | undefined };
type P = Path[number];

export class Neighbours {
	private cells = new Map<string, Shell[]>();

	constructor(shells: Shell[]) {
		for (const s of shells) {
			const b = boundsOf(s.rings);
			for (let i = Math.floor(b.minX / CELL); i <= Math.floor(b.maxX / CELL); i++)
				for (let j = Math.floor(b.minZ / CELL); j <= Math.floor(b.maxZ / CELL); j++) {
					const key = `${i},${j}`;
					const cell = this.cells.get(key);
					if (cell) cell.push(s);
					else this.cells.set(key, [s]);
				}
		}
	}

	/** The highest building at a point given in millimetres, other than `but`. */
	at(X: number, Y: number, but?: Shell): Shell | undefined {
		const key = `${Math.floor(X / MM / CELL)},${Math.floor(Y / MM / CELL)}`;
		let best: Shell | undefined;
		for (const s of this.cells.get(key) ?? [])
			if (
				s !== but &&
				s.bottom < 2.5 &&
				s.top > (best?.top ?? 0) &&
				inside(s.rings[0]!, X, Y) &&
				!s.rings.slice(1).some((hole) => inside(hole, X, Y))
			)
				best = s;
		return best;
	}

	/** Whether a neighbour hides the wall there: no slit between them, no gateway under it. */
	hides(s: Shell, other: Shell, a: P, b: P, t: number, nx: number, ny: number): boolean {
		if (other.bottom > s.bottom + 0.5) return false;
		const at = [a.X + (b.X - a.X) * t - nx * 120, a.Y + (b.Y - a.Y) * t - ny * 120] as const;
		return this.at(...at, s) === other;
	}

	/** The stretches of an edge by what touches them, looked up every half metre. */
	along(s: Shell, a: P, b: P, nx: number, ny: number): Run[] {
		const len = Math.hypot(b.X - a.X, b.Y - a.Y) / MM;
		const n = Math.max(Math.ceil(len / 0.5), 1);
		const found = (t: number) =>
			this.at(a.X + (b.X - a.X) * t - nx * 350, a.Y + (b.Y - a.Y) * t - ny * 350, s);
		const runs: Run[] = [];
		for (let i = 0; i < n; i++) {
			const other = found((i + 0.5) / n);
			const last = runs.at(-1);
			if (last && last.other !== other) {
				const ends = reach(found, last.other, (i - 0.5) / n, (i + 0.5) / n);
				const begins = reach(found, other, (i + 0.5) / n, (i - 0.5) / n);
				const higher = (last.other?.top ?? 0) > (other?.top ?? 0);
				const slit = (begins - ends) * len > 0.05;
				last.end = slit || higher ? ends : begins;
				if (slit) runs.push({ end: begins, other: found((ends + begins) / 2) });
			}
			if (last && last.other === other) last.end = (i + 1) / n;
			else runs.push({ end: (i + 1) / n, other });
		}
		return whole(runs, len);
	}
}

/**
 * How far along an edge somebody stands, from a place where he does towards one where he does not.
 * The wall behind him is left out, and half a metre too much of that is a hole in the house.
 */
function reach(
	found: (t: number) => Shell | undefined,
	who: Shell | undefined,
	from: number,
	to: number
): number {
	let [here, past] = [from, to];
	for (let k = 0; k < 6; k++) {
		const middle = (here + past) / 2;
		if (found(middle) === who) here = middle;
		else past = middle;
	}
	return here;
}

/**
 * A stretch of less than a metre is mostly a crack in the map, so it goes with the one beside it;
 * but never with one whose house is higher than its own, or a slit stays open in the wall there.
 */
function whole(runs: Run[], len: number): Run[] {
	const high = (r: Run | undefined) => (r ? (r.other?.top ?? 0) : Infinity);
	for (let i = 0; i < runs.length && runs.length > 1; i++) {
		if ((runs[i]!.end - (runs[i - 1]?.end ?? 0)) * len > 1) continue;
		const own = high(runs[i]);
		const [last, next] = [high(runs[i - 1]), high(runs[i + 1])];
		if (last > own && next > own) continue;
		// The higher of those that fit is the one more like it.
		if (next > own || (last <= own && last >= next)) runs[i - 1]!.end = runs[i]!.end;
		runs.splice(i--, 1);
	}
	// What a crack kept apart is one wall again.
	return runs.filter((r, i) => i === runs.length - 1 || runs[i + 1]!.other !== r.other);
}

/** True when most of an edge touches neighbours at least two thirds as high. */
export function party(s: Shell, runs: Run[]): boolean {
	let share = 0;
	runs.forEach((r, i) => {
		if (r.other && r.other.top > s.top * 0.66) share += r.end - (runs[i - 1]?.end ?? 0);
	});
	return share > 0.5;
}

/** Where people stroll and shop: a ground floor here is a shop window. */
const SHOPPING = new Set(
	`Marienplatz,Kaufingerstraße,Neuhauser Straße,Sendlinger Straße,Theatinerstraße,Weinstraße,
	Rosenstraße,Rindermarkt,Tal,Maximilianstraße,Residenzstraße,Perusastraße,Maffeistraße,
	Dienerstraße,Schäfflerstraße,Viktualienmarkt,Karlsplatz (Stachus),Karlsplatz,Sonnenstraße,
	Brienner Straße,Färbergraben,Altheimer Eck,Fürstenfelder Straße,Hackenstraße,Oberanger,
	Frauenplatz,Frauenstraße,Burgstraße,Sparkassenstraße,Orlandostraße,Platzl,Pfisterstraße,
	Petersplatz,Reichenbachstraße,Reichenbachplatz,Gärtnerplatz,Müllerstraße,Fraunhoferstraße,
	Türkenstraße,Schellingstraße,Amalienstraße,Odeonsplatz,Promenadeplatz,Pacellistraße,
	Westenriederstraße,Zweibrückenstraße,Isartorplatz,Sendlinger-Tor-Platz,Lindwurmstraße,
	Bayerstraße,Schillerstraße,Goethestraße,Schwanthalerstraße,Augustenstraße,Theresienstraße,
	Schützenstraße,Hofstatt,Maximiliansplatz,Rosental,Eisenmannstraße,Damenstiftstraße,
	Kreuzstraße,Herzogspitalstraße,Falkenturmstraße,Am Kosttor,Wittelsbacherplatz,Lenbachplatz`
		.split(',')
		.map((name) => name.trim())
);
const ROADS = new Set(
	'pedestrian,living_street,residential,unclassified,tertiary,secondary,primary,trunk'.split(',')
);
export const FACING = ['yard', 'street', 'shops', 'joined'] as const;
export type Facing = (typeof FACING)[number];

type Piece = { a: Pt; b: Pt; shops: boolean };
const REACH = 32;

export class Streets {
	private cells = new Map<string, Piece[]>();

	constructor() {
		for (const row of rows('segment')) {
			if (row.subtype !== 'road' || !openParts(row).length) continue;
			const shops = SHOPPING.has(row.names?.primary ?? '');
			if (!ROADS.has(String(row.class)) && !shops) continue;
			for (const line of linesOfRow(row.geometry))
				for (let i = 1; i < line.length; i++) this.put({ a: line[i - 1]!, b: line[i]!, shops });
		}
	}

	private put(piece: Piece): void {
		const { a, b } = piece;
		const span = (k: 0 | 1) => [
			Math.floor((Math.min(a[k], b[k]) - REACH) / REACH),
			Math.floor((Math.max(a[k], b[k]) + REACH) / REACH)
		];
		const [i0, i1] = span(0) as [number, number];
		const [j0, j1] = span(1) as [number, number];
		for (let i = i0; i <= i1; i++)
			for (let j = j0; j <= j1; j++) {
				const key = `${i},${j}`;
				const cell = this.cells.get(key);
				if (cell) cell.push(piece);
				else this.cells.set(key, [piece]);
			}
	}

	/** What a wall looks out on: the nearest street it faces with no house in between. */
	facing(s: Shell, x: number, z: number, nx: number, nz: number, near: Neighbours): Facing {
		const key = `${Math.floor(x / REACH)},${Math.floor(z / REACH)}`;
		let best: Facing = 'yard';
		let least = REACH;
		for (const { a, b, shops } of this.cells.get(key) ?? []) {
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
			const u = Math.min(Math.max(t, 0), 1);
			const [wx, wz] = [a[0] + dx * u - x, a[1] + dz * u - z];
			const far = Math.hypot(wx, wz);
			// A shopping street a few steps further away still makes the wall a shop front.
			const cost = shops ? far * 0.6 : far;
			if (cost >= least || (wx * nx + wz * nz) / (far || 1) < 0.35) continue;
			let free = true;
			for (let r = 1.5; r < far && free; r += 1.5)
				free = !near.at((x + (wx / far) * r) * MM, (z + (wz / far) * r) * MM, s);
			if (!free) continue;
			least = cost;
			best = shops ? 'shops' : 'street';
		}
		return best;
	}
}
