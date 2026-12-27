// The tram's tracks as a network with a direction, and the lines that run on it. The map draws every
// track the way it is used, which the gate checks: trams keep right, their twin is on the left.
import type { Pt } from '../../../city/geo';
import { cut, dist, even, lengthOf, nearest, pointAt, smooth, turn } from './line';
import { keyOf, type Street } from './streets';

/** Trams are followed this far out, so they leave the drawn centre before they turn back. */
const FAR = 1750;

type Piece = { line: Pt[]; length: number; from: string; to: string; next: Piece[] };
export type Route = { number: string; to: string; line: Pt[] };

const WEST = '-1690,-187';
const HBF = '-1050,-214';
const STACHUS = '-783,32';
const SENDLINGER = '-706,457 -424,716';
const ISAR = '-318,684 526,398';
const MAXIMILIAN = '60,-300 929,-40 1640,190';

/** The lines through the centre: number, both ends and the places they pass, in metres. */
const LINES = [
	['19', 'Pasing', 'Berg am Laim', `${WEST} ${HBF} -707,-280 ${MAXIMILIAN}`],
	['16', 'Romanplatz', 'St. Emmeram', `${WEST} ${STACHUS} ${SENDLINGER} ${ISAR} 1640,165`],
	['18', 'Gondrellplatz', 'Effnerplatz', `${WEST} ${STACHUS} ${SENDLINGER} ${ISAR} 1500,-1000`],
	['27', 'Petuelring', 'Giesing', `-300,-1450 -707,-280 ${STACHUS} ${SENDLINGER} 500,1690`],
	['17', 'Amalienburgstr.', 'Schwanseestr.', `${WEST} ${STACHUS} ${SENDLINGER} 500,1690`],
	['21', 'Westfriedhof', 'St.-Veit-Str.', `-1350,-1450 -1080,-405 -778,-257 ${MAXIMILIAN}`]
] as const;
const placesOf = (list: string) => list.split(' ').map((p): Pt => p.split(',').map(Number) as Pt);

const inside = ([x, z]: Pt) => Math.abs(x) < FAR && Math.abs(z) < FAR;

function pieces(streets: Street[]): Pt[][] {
	const lines = streets
		.filter((s) => s.kind === 'rail-tram')
		.map((s) => s.line)
		.flatMap((line) => {
			const out: Pt[][] = [];
			let now: Pt[] = [];
			for (const p of line) {
				if (inside(p)) now.push(p);
				else if (now.length) {
					out.push([...now, p]);
					now = [];
				} else now = [];
			}
			return [...out, now].filter((l) => l.length > 1);
		});
	const uses = new Map<string, number>();
	for (const l of lines) for (const p of l) uses.set(keyOf(p), (uses.get(keyOf(p)) ?? 0) + 1);
	return lines.flatMap((line) => {
		const out: Pt[][] = [];
		let now: Pt[] = [line[0]!];
		for (const p of line.slice(1)) {
			now.push(p);
			if (uses.get(keyOf(p))! > 1 || p === line.at(-1)) {
				if (lengthOf(now) > 0.1) out.push(now);
				now = [p];
			}
		}
		return out;
	});
}

const straightOn = (a: Pt[], b: Pt[]) =>
	Math.abs(turn(pointAt(a, lengthOf(a) - 0.5).dir, pointAt(b, 0.5).dir)) < 0.7;

function directed(lines: Pt[][]): Piece[] {
	const list = lines.map(
		(line): Piece => ({
			line,
			length: lengthOf(line),
			from: keyOf(line[0]!),
			to: keyOf(line.at(-1)!),
			next: []
		})
	);
	for (const a of list)
		a.next = list.filter((b) => b.from === a.to && a !== b && straightOn(a.line, b.line));
	return list;
}

type Step = { piece: Piece; seen: number; cost: number; before?: Step };

/** The shortest way from one piece past every place in turn. */
function reach(from: Piece, via: Pt[], net: Piece[]): Piece[] {
	const passes = new Map(net.map((p) => [p, via.map((v) => nearest(p.line, v).d < 26)]));
	const on = (p: Piece, seen: number) => {
		while (seen < via.length && passes.get(p)![seen]) seen++;
		return seen;
	};
	const id = new Map(net.map((p, i) => [p, i]));
	const key = (p: Piece, seen: number) => id.get(p)! * 16 + seen;
	const open: Step[] = [{ piece: from, seen: on(from, 0), cost: 0 }];
	const done = new Set<number>();
	while (open.length) {
		let k = 0;
		for (let i = 1; i < open.length; i++) if (open[i]!.cost < open[k]!.cost) k = i;
		const [now] = open.splice(k, 1) as [Step];
		if (done.has(key(now.piece, now.seen))) continue;
		done.add(key(now.piece, now.seen));
		if (now.seen === via.length) {
			const way: Piece[] = [];
			for (let s: Step | undefined = now; s; s = s.before) way.unshift(s.piece);
			return way;
		}
		for (const n of now.piece.next) {
			const seen = on(n, now.seen);
			if (!done.has(key(n, seen)))
				open.push({ piece: n, seen, cost: now.cost + n.length, before: now });
		}
	}
	return [];
}

/** The nearest point of any track: the places above are only good to a few dozen metres. */
function onTrack(p: Pt, net: Piece[]): Pt {
	let best = { d: Infinity, at: p };
	for (const { line } of net) {
		const near = nearest(line, p);
		if (near.d < best.d) best = { d: near.d, at: pointAt(line, near.at).p };
	}
	return best.at;
}

function along(places: Pt[], net: Piece[]): Pt[] {
	const via = places.map((p) => onTrack(p, net));
	let best: Pt[] = [];
	for (const p of net) {
		const near = nearest(p.line, via[0]!);
		if (near.d > 24) continue;
		const way = reach(p, via, net);
		if (!way.length) continue;
		const line = way.flatMap((q, i) => (i ? q.line.slice(1) : q.line));
		const whole = cut(line, near.at, Math.max(nearest(line, via.at(-1)!).at, near.at + 1));
		if (!best.length || lengthOf(whole) < lengthOf(best)) best = whole;
	}
	return best;
}

export function buildRoutes(streets: Street[]): Route[] {
	const net = directed(pieces(streets));
	return LINES.flatMap(([number, west, east, list]) => [
		{ number, to: east, line: along(placesOf(list), net) },
		{ number, to: west, line: along(placesOf(list).reverse(), net) }
	])
		.filter((r) => r.line.length > 1)
		.map((r) => ({ ...r, line: smooth(even(r.line, 2), 2, 2) }));
}

/** Every track once, for the wires above them. */
export const allTracks = (streets: Street[]): Pt[][] =>
	pieces(streets).filter((l) => dist(l[0]!, l.at(-1)!) > 1 || lengthOf(l) > 3);
