// The mapped foot ways come in short pieces. Here they are joined into long walks, each with a
// guess of what kind of place it is, because that decides how many people are there and when.
import type { Pt } from '../../city/geo';
import type { Floor } from './floor';
import { lengthOf, type Street } from './streets';

export const PLACES = ['shop', 'old', 'walk', 'park', 'yard'] as const;
export type Place = (typeof PLACES)[number];
export type Chain = {
	line: Pt[];
	place: Place;
	name: string;
	/** Found on the ground plan, not on the map: what is mapped gets the room first. */
	late?: boolean;
	/** How many times the usual number of people walk here. */
	busy?: number;
};

const ON_FOOT = new Set(['pedestrian', 'living_street', 'footway', 'path']);
/** The streets everybody comes for. */
const SHOPS = new Set([
	'Kaufingerstraße',
	'Neuhauser Straße',
	'Marienplatz',
	'Weinstraße',
	'Theatinerstraße',
	'Sendlinger Straße',
	'Rosenstraße',
	'Karlsplatz (Stachus)',
	'Viktualienmarkt',
	'Residenzstraße',
	'Odeonsplatz',
	'Platzl',
	'Max-Joseph-Platz'
]);

const key = ([x, z]: Pt) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
type End = { piece: number; tail: boolean; dx: number; dz: number };

/** The way a piece leaves its end, a few metres in. */
function leaving(line: Pt[], tail: boolean): [number, number] {
	const p = tail ? line[line.length - 1]! : line[0]!;
	const step = tail ? -1 : 1;
	let i = tail ? line.length - 1 : 0;
	let q = p;
	while (i + step >= 0 && i + step < line.length) {
		i += step;
		q = line[i]!;
		if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 4) break;
	}
	const size = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
	return [(q[0] - p[0]) / size, (q[1] - p[1]) / size];
}

/** Pairs the ends that meet, straightest first; a turn sharper than 50 degrees ends a walk. */
function pairs(pieces: Street[]): Map<string, End> {
	const meet = new Map<string, End[]>();
	pieces.forEach((s, piece) => {
		for (const tail of [false, true]) {
			const [dx, dz] = leaving(s.line, tail);
			const k = key(tail ? s.line[s.line.length - 1]! : s.line[0]!);
			meet.set(k, [...(meet.get(k) ?? []), { piece, tail, dx, dz }]);
		}
	});
	const next = new Map<string, End>();
	for (const ends of meet.values()) {
		const fits: { a: End; b: End; bend: number }[] = [];
		ends.forEach((a, i) =>
			ends.slice(i + 1).forEach((b) => {
				const bend = a.dx * b.dx + a.dz * b.dz;
				const alike =
					(pieces[a.piece]!.kind === 'pedestrian') === (pieces[b.piece]!.kind === 'pedestrian');
				if (a.piece !== b.piece && alike && bend < -0.64) fits.push({ a, b, bend });
			})
		);
		const used = new Set<End>();
		for (const { a, b } of fits.sort((p, q) => p.bend - q.bend)) {
			if (used.has(a) || used.has(b)) continue;
			used.add(a).add(b);
			next.set(`${a.piece}:${a.tail}`, b);
			next.set(`${b.piece}:${b.tail}`, a);
		}
	}
	return next;
}

export function* joinChains(streets: Street[], floor: Floor): Generator<void, Chain[]> {
	const pieces = streets.filter((s) => ON_FOOT.has(s.kind) && s.line.length > 1);
	const next = pairs(pieces);
	yield;
	const done = new Set<number>();
	const chains: Chain[] = [];
	const run = (piece: number, tail: boolean): Pt[] => {
		const out: Pt[] = [];
		let at: { piece: number; tail: boolean } | undefined = { piece, tail };
		while (at && !done.has(at.piece)) {
			done.add(at.piece);
			const line = pieces[at.piece]!.line;
			// Entering at the tail means walking the piece backwards.
			out.push(...(at.tail ? [...line].reverse() : line));
			at = next.get(`${at.piece}:${!at.tail}`);
		}
		return out;
	};
	const order = pieces
		.map((s, i) => ({ i, long: lengthOf(s.line) + (SHOPS.has(s.name) ? 1e4 : 0) }))
		.sort((a, b) => b.long - a.long);
	for (const { i } of order) {
		if (done.has(i)) continue;
		const ahead = run(i, false);
		const back = next.get(`${i}:false`);
		const behind = back && !done.has(back.piece) ? run(back.piece, back.tail) : [];
		const line = [...behind.reverse(), ...ahead].filter(
			(p, k, all) => !k || Math.hypot(p[0] - all[k - 1]![0], p[1] - all[k - 1]![1]) > 0.05
		);
		if (line.length > 1)
			chains.push({ line, name: pieces[i]!.name, place: placeOf(pieces[i]!, line, floor) });
		yield;
	}
	return chains;
}

function placeOf(first: Street, line: Pt[], floor: Floor): Place {
	if (SHOPS.has(first.name) && first.kind === 'pedestrian') return 'shop';
	if (first.kind === 'pedestrian' || first.kind === 'living_street') return 'old';
	let [road, green, n] = [0, 0, 0];
	for (let i = 1; i < line.length; i++) {
		const [ax, az] = line[i - 1]!;
		const [bx, bz] = line[i]!;
		const size = Math.hypot(bx - ax, bz - az);
		const [nx, nz] = [-(bz - az) / (size || 1), (bx - ax) / (size || 1)];
		for (let d = 1; d < size; d += 4) {
			const [x, z] = [ax + ((bx - ax) * d) / size, az + ((bz - az) * d) / size];
			const sides = [-6, -3.5, 3.5, 6].map((o) => [x + nx * o, z + nz * o] as const);
			n++;
			if (sides.some(([sx, sz]) => floor.driven(sx, sz))) road++;
			if (sides.some(([sx, sz]) => floor.is(sx, sz, 'grass') || floor.is(sx, sz, 'wood'))) green++;
		}
	}
	if (!n) return 'yard';
	if (road / n > 0.4) return 'walk';
	if (green / n > 0.4) return 'park';
	return 'yard';
}
