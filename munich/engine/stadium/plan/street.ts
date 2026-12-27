// How people come to the gates: along the pavement of Grünwalder Straße from the trams in the north
// and the underground in the south, from the ticket hatches, along the street in the south, and on
// the path over the high bank. Whoever has a place walks the same way home.
import type { Pt } from '../../../city/geo';
import type { Gate } from './ground';

/** Between the queue rails and the trees at the kerb, from the north end of our pavement round the
 * corner in the south-east. */
const FRONT: readonly Pt[] = [
	[86.2, -51],
	[86.4, -40],
	[86.5, 2.6],
	[86.3, 22],
	[85.4, 31],
	[83.6, 42],
	[81.9, 56],
	[80.4, 63.6]
];
/** On from there along the street in the south to the players' and the crowd's southern gates. */
const SOUTH: readonly Pt[] = [
	[80.4, 63.6],
	[74, 64.3],
	[70, 64.6],
	[-18.75, 64.4]
];
/** From the street in the south-west round the west curve, on the path over the bank. */
const BANK: readonly Pt[] = [
	[-97, 63],
	[-95.8, 34],
	[-96.4, 8],
	[-95.4, -20],
	[-91, -40],
	[-86.4, -51.4]
];
/** Where one leaves the hatches of the northern ticket office, and how far they reach. */
const HATCH = { x: 86.4, from: -33, to: -6 } as const;
/** Metres somebody walks at most from where they come into the picture to their place: further than
 * that, and they would have to run to be there in time. */
const MOST = 160;

const far = (way: readonly Pt[]): number =>
	way.reduce(
		(m, p, i) => (i ? m + Math.hypot(p[0] - way[i - 1]![0], p[1] - way[i - 1]![1]) : 0),
		0
	);

/** The part of a line from its beginning to the spot nearest to another. */
function until(line: readonly Pt[], to: Pt): Pt[] {
	let [least, cut, at]: [number, number, Pt] = [Infinity, 0, line[0]!];
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
		const u = ((to[0] - a[0]) * ex + (to[1] - a[1]) * ez) / (ex * ex + ez * ez);
		const t = Math.min(Math.max(u, 0), 1);
		const p: Pt = [a[0] + ex * t, a[1] + ez * t];
		const off = Math.hypot(to[0] - p[0], to[1] - p[1]);
		if (off < least) [least, cut, at] = [off, i, p];
	}
	return [...line.slice(0, cut), at];
}
const back = (line: readonly Pt[]): Pt[] => [...line].reverse();

/** Every way to the spot before a gate that somebody may take. */
function waysTo(gate: Gate, to: Pt, luck: number): Pt[][] {
	const [north, south] = [FRONT, back(FRONT)];
	const corner = SOUTH[0]!;
	switch (gate.name) {
		case 'NORD': {
			const hatch: Pt = [HATCH.x, HATCH.from + (HATCH.to - HATCH.from) * luck];
			return [until(north, to), [hatch, until(FRONT, to).at(-1)!], until(south, to)];
		}
		case 'OST':
			return [until(north, to), until(south, to)];
		case 'SÜD I':
			return [[...north, ...until(SOUTH, to).slice(1)], until(SOUTH, to)];
		case 'SÜD II':
			return [[...until(south, corner), ...until(SOUTH, to).slice(1)]];
		case 'WEST':
			return [[BANK[0]!]];
		case 'NORDWEST':
			return [BANK.slice()];
		default:
			return [];
	}
}

/**
 * The way along the street to the spot before a gate, for somebody who has `rest` metres to go from
 * there; `luck` and `aside`, 0 to 1, say which way, and where on the pavement. Empty for whoever has
 * too far to go: they come out of the crowd at the gate.
 */
export function approach(gate: Gate, to: Pt, rest: number, luck: number, aside: number): Pt[] {
	const ways = waysTo(gate, to, (luck * 7) % 1).filter((w) => far([...w, to]) + rest < MOST);
	const way = ways[Math.floor(luck * ways.length)];
	if (!way) return [];
	return way.map(([x, z], i): Pt => {
		// Beside each other: to the side of the way they go.
		const [p, q] = [way[Math.max(i - 1, 0)]!, way[i + 1] ?? to];
		const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
		const long = Math.hypot(dx, dz) || 1;
		const off = (aside - 0.5) * 0.95;
		return [x - (dz / long) * off, z + (dx / long) * off];
	});
}
