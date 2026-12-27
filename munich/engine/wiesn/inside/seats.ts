// Who is where in a hall: a place on every bench, the band, the crew behind the bars, cooks,
// stewards at the doors, those who queue and those who stand round the band; and how full and how
// merry a hall is over the day. Children have lemonade and are gone by eight in the evening.
import { type Area, BENCH, BODY, type Hall, type Place, type Pt, TABLE } from './measure';
import { luck } from './tables';
import { free, middleAt, round, wayTo } from './walk';

/** One place in forty is kept for the walker, always at the end of a row, beside an aisle. */
export const KEPT = 1 / 40;
/** One in thirty guests is a child, on the ground floor and near a door of the family boxes. */
export const CHILDREN = 1 / 30;

type Seed = { seed: number; rank: number };
const lot = (h: Hall, kind: number, i: number): Seed => {
	const seed = 8_000_000 + h.n * 65_536 + kind * 8192 + i;
	return { seed, rank: luck(seed, 11) };
};

/** Both benches of every table. */
function sitting(h: Hall): Place[] {
	const out: Place[] = [];
	const ends = h.tables.reduce((n, t) => n + t.ends.length * 2, 0);
	const all = h.tables.reduce((n, t) => n + t.per * 2, 0);
	const share = (all * KEPT) / ends;
	for (const t of h.tables) {
		// Bays fill table by table: those near the band first, corners last.
		const near = Math.hypot(t.x - h.band.x, t.z - h.band.z) / h.tent.deep;
		const mood =
			0.55 * Math.min(near + (t.zone === 'box' ? 0.15 : 0), 1) + 0.35 * luck(h.n, t.n, 5);
		const step = TABLE.long / t.per;
		// u runs along the table, v across it: from one bench to the other.
		const put = (u: number, v: number): Pt => (t.along ? [t.x + v, t.z + u] : [t.x + u, t.z + v]);
		for (const bench of [-1, 1] as const)
			for (let seat = 0; seat < t.per; seat++) {
				const { seed } = lot(h, 0, out.length);
				const end = seat === 0 ? -1 : seat === t.per - 1 ? 1 : 0;
				const [x, z] = put((seat - (t.per - 1) / 2) * step, bench * BENCH.out);
				const from = put(end * (TABLE.long / 2 + BODY + 0.1), bench * BENCH.out);
				const reached = end !== 0 && t.ends.includes(end) && luck(seed, 3) < share;
				const kept = reached && free(h, from[0], t.y, from[1]);
				const p: Place = {
					...{ x, y: t.y, z, does: 'sit', table: t.n, bench, seat },
					face: t.along ? (-bench * Math.PI) / 2 : bench > 0 ? Math.PI : 0,
					...{ free: kept, rank: mood + 0.1 * luck(seed, 11), seed }
				};
				if (kept) p.from = from;
				out.push(p);
			}
	}
	// The same share of the places fills with every step of the rank.
	const order = [...out].sort((p, q) => p.rank - q.rank);
	for (const [i, p] of order.entries()) p.rank = i / order.length;
	return out;
}

const on = (
	h: Hall,
	kind: number,
	i: number,
	does: Place['does'],
	x: number,
	z: number,
	y: number
) =>
	({
		...{ x, y, z, face: 0, does, table: -1, bench: 0, seat: i, free: false },
		...lot(h, kind, i)
	}) as Place;

/** The band in two arcs, all looking out over the hall to the doors, and the one who conducts. */
function band(h: Hall): Place[] {
	const { x, z, r, y } = h.band;
	// How many stand on each side of the steps, and how far from the middle.
	const arcs =
		r > 4
			? ([
					[3, r - 2.4],
					[5, r - 1]
				] as const)
			: ([
					[2, r - 1.95],
					[3, r - 0.85]
				] as const);
	const out = arcs.flatMap(([n, by], k) =>
		[-1, 1].flatMap((side) =>
			Array.from({ length: n }, (_, i) => {
				const [gap, end] = [1 / by, Math.PI * 0.53];
				const a = Math.PI * 1.5 + side * (gap + ((end - gap) * i) / (n - 1));
				const at = [x + Math.cos(a) * by, z + Math.sin(a) * by] as const;
				const p = on(h, 1, k * 32 + (side + 1) * 8 + i, 'play', ...at, y);
				return Object.assign(p, { rank: 0 });
			})
		)
	);
	const lead = on(h, 1, 63, 'play', x, z + r * 0.42, y);
	return [...out, Object.assign(lead, { rank: 0, face: Math.PI })];
}

/** Crew at the taps, guests and waitresses before the bar, cooks, and two stewards at each door. */
function working(h: Hall): Place[] {
	const out: Place[] = [];
	let i = 0;
	const put = (
		does: Place['does'],
		x: number,
		z: number,
		y: number,
		face: number,
		rank?: number
	) => {
		const p = Object.assign(on(h, 2, i++, does, x, z, y), { face });
		if (rank !== undefined) p.rank = rank;
		out.push(p);
	};
	for (const c of h.counters) {
		const side = c.x0 > 0 ? 1 : -1;
		const crew = side > 0 ? c.crew.x0 + 0.35 : c.crew.x1 - 0.35;
		const guests = side > 0 ? c.x0 - 0.4 : c.x1 + 0.4;
		c.taps.forEach(([, z], k) => {
			put('draw', crew, z, c.y, c.face, k % 2 ? 0.3 : 0);
			put('queue', guests, z + 0.35, c.y, c.face + Math.PI);
			put('queue', guests, z - 0.35, c.y, c.face + Math.PI);
		});
	}
	for (const k of h.kitchens)
		for (const [n, w] of k.hatches.entries()) {
			const x = (w.x0 + w.x1) / 2;
			put('cook', x - 0.6, k.z1 - 0.6, h.tables[0]!.y, 0, 0.1);
			put('cook', x + 0.6, k.fires[n]!.z1 + 0.45, h.tables[0]!.y, Math.PI, 0.2);
			put('queue', x + 0.3, k.z1 + 0.45 + 0.4, h.tables[0]!.y, Math.PI);
		}
	for (const d of h.doors)
		for (const side of [-1, 1])
			put('steward', d.x + side * (d.wide / 2 - 0.4), -0.9, 0, (-side * Math.PI) / 5, 0);
	return out;
}

/** Those who stand and dance round the band. A ring beside the railing stays free to walk. */
function standing(h: Hall): Place[] {
	const out: Place[] = [];
	const { x, z, r, pit, steps } = h.band;
	const by = r + 0.55;
	const n = Math.floor((Math.PI * 2 * by) / 0.62);
	for (let i = 0; i < n; i++) {
		const a = (i / n) * Math.PI * 2;
		const p = on(h, 3, i, 'stand', x + Math.cos(a) * by, z + Math.sin(a) * by, h.tables[0]!.y);
		if (luck(p.seed, 4) < 0.25 || pit - by < 1) continue;
		if (Math.abs(p.x) < steps.x1 + 0.7 && p.z < z) continue;
		p.face = Math.atan2(x - p.x, z - p.z) + (luck(p.seed, 5) - 0.5) * 1.6;
		if (free(h, p.x, p.y, p.z)) out.push(p);
	}
	return out;
}

/** Metres from one little group in an aisle to the next, and how far from its middle they stand. */
const [GROUPS, CLOSE] = [1.32, 0.34] as const;
/** Before the ends of the tables along the great aisle, metres from its middle. */
const BESIDE = 1.7;
/** The lines along which people stand in the aisles: in the middle of the great one between its two
 * files, and at the edges of all others, where no waitress comes by. A line runs from a to b. */
function linesOf(h: Hall) {
	const [middle, front, back] = h.aisles as [Area, Area, Area];
	const { room, edge } = h;
	const row = (
		at: number,
		a: number,
		b: number,
		along: boolean,
		look: number,
		each: number = GROUPS
	) => ({
		...{ at, a, b, along, look, each }
	});
	const side = [-1, 1].map((s) =>
		row(s * (edge - 0.34), room.z0 + 5, room.z1 - 5, true, (-s * Math.PI) / 2)
	);
	const across = h.aisles
		.slice(3)
		.filter((a) => a.x0 < 0 && a.x1 > 0)
		.flatMap((a) => [
			row(a.z0 + 0.34, -edge + 2, edge - 2, false, 0, 2 * GROUPS),
			row(a.z1 - 0.34, -edge + 2 + GROUPS, edge - 2, false, Math.PI, 2 * GROUPS)
		]);
	return [
		// By turns in the middle and at the edges, so that there is always a gap to step into before
		// somebody with ten glasses.
		row(0, middle.z0, middle.z1 - 1.2, true, 0, 2 * GROUPS),
		row(-BESIDE, middle.z0 + GROUPS, middle.z1 - 0.6, true, -Math.PI / 2, 2 * GROUPS),
		row(BESIDE, middle.z0 + GROUPS, middle.z1 - 0.6, true, Math.PI / 2, 2 * GROUPS),
		...side,
		...across,
		row(front.z1 - 0.4, -edge + 3, edge - 3, false, Math.PI),
		row(front.z0 + 0.3, -edge + 3, edge - 3, false, Math.PI),
		row(back.z0 + 0.4, -edge + 3, edge - 3, false, 0),
		row(back.z1 - 0.3, -edge + 3, edge - 3, false, 0)
	];
}
/** Room between somebody who stands about and a way that others walk, and any other person. */
const [PASS, APART] = [0.8, 0.6] as const;
type Piece = readonly [Pt, Pt];
/** Everywhere the walker goes to a place that is kept free, and the waitresses with their glasses. */
function waysOf(h: Hall, seats: readonly Place[]): Piece[] {
	const pieces = new Map<string, Piece>();
	const take = (way: readonly Pt[]) => {
		for (let i = 1; i < way.length; i++) {
			const [a, b] = [way[i - 1]!, way[i]!];
			pieces.set(`${a.map((v) => v.toFixed(1))} ${b.map((v) => v.toFixed(1))}`, [a, b]);
		}
	};
	for (const p of seats) if (p.free) take(wayTo(h, p));
	for (const ring of roundsOf(h)) take([...ring, ring[0]!]);
	return [...pieces.values()];
}
/** Whether two points are nearer than `r`; hypot() is slow, and this is asked a million times. */
const near = (dx: number, dz: number, r: number): boolean =>
	dx < r && dx > -r && dz < r && dz > -r && dx * dx + dz * dz < r * r;
/** Whether a place lies nearer than PASS to a straight piece of a way. */
function beside([[ax, az], [bx, bz]]: Piece, x: number, z: number): boolean {
	if (Math.min(ax, bx) > x + PASS || Math.max(ax, bx) < x - PASS) return false;
	const [dx, dz] = [bx - ax, bz - az];
	const t = ((x - ax) * dx + (z - az) * dz) / Math.max(dx * dx + dz * dz, 1e-9);
	const s = Math.min(Math.max(t, 0), 1);
	return near(ax + dx * s - x, az + dz * s - z, PASS);
}
/** Those who have found no bench, or have met somebody: by twos and threes in the aisles, glass in
 * hand. Nobody stands before a door, on a stair, or where one gets to a place that is kept free. */
function chatting(h: Hall, there: readonly Place[]): Place[] {
	const out: Place[] = [];
	const ways = waysOf(h, there);
	const ground = there.filter((p) => p.y < 1);
	const kept = ground.filter((p) => p.from).map((p) => p.from!);
	const y = h.tables[0]!.y;
	const { band } = h;
	const clear = (x: number, z: number): boolean => {
		const ring = Math.hypot(x - band.x, z - band.z) - band.r;
		return (
			free(h, x, y, z, 0.3) &&
			(ring < 0.75 || ring > 2.05) &&
			!(Math.abs(x) < 2 && z < band.z && z > band.steps.foot - 2.2) &&
			!ground.some((p) => near(p.x - x, p.z - z, APART)) &&
			!kept.some(([a, b]) => near(a - x, b - z, 1.1)) &&
			!ways.some((w) => beside(w, x, z)) &&
			!h.doors.some((d) => Math.abs(d.x - x) < d.wide / 2 + 0.7 && z > h.room.z1 - 3.6) &&
			!h.stairs.some((s) => x > s.x0 - 0.8 && x < s.x1 + 0.8 && Math.abs(z - s.foot) < 1.6)
		);
	};
	let i = 0;
	for (const [n, l] of linesOf(h).entries())
		for (let v = l.a + 0.7; v < l.b; v += l.each) {
			const roll = luck(h.n, n * 512 + Math.round(v * 2), 23);
			const people = roll < 0.1 ? 0 : roll < 0.75 ? 2 : 1;
			for (let k = 0; k < people; k++) {
				const off = v + (people > 1 ? (k ? CLOSE : -CLOSE) : (roll - 0.8) * 0.8);
				const [x, z] = l.along ? [l.at, off] : [off, l.at];
				const p = on(h, 4, i++, 'stand', x, z, y);
				// Two look at each other, whoever is alone looks over the tables.
				const other = l.along ? (k ? Math.PI : 0) : k ? -Math.PI / 2 : Math.PI / 2;
				p.face = (people > 1 ? other : l.look) + (luck(p.seed, 5) - 0.5) * 0.9;
				if (!clear(x, z)) continue;
				out.push(p);
				ground.push(p);
			}
		}
	return out;
}

const made = new WeakMap<Hall, Place[]>();
/** Everybody's place in a hall, the walker's own included. */
export function placesOf(h: Hall): Place[] {
	let all = made.get(h);
	if (!all) {
		const there = [...sitting(h), ...band(h), ...working(h), ...standing(h)];
		all = [...there, ...chatting(h, there)];
		made.set(h, all);
	}
	return all;
}

const ease = (from: number, to: number, v: number) => {
	const f = Math.min(Math.max((v - from) / (to - from), 0), 1);
	return f * f * (3 - 2 * f);
};
/** How full the halls are, 0 to 1: open at ten, hardly a free bench from one, full from five, empty
 * by midnight. */
export const fullAt = (hour: number): number =>
	(0.92 * ease(10, 13.2, hour) + 0.08 * ease(15, 17.5, hour)) * (1 - ease(22.7, 23.7, hour));
/** Share of the guests who stand on their benches, sing and sway: from the afternoon on. */
export const merryAt = (hour: number): number =>
	Math.min(0.03 * ease(12, 14, hour) + 0.62 * ease(16.5, 21, hour), 1) *
	(1 - ease(22.9, 23.4, hour));
/** Whether a guest is a child at this hour; children have lemonade. */
export const isChild = (p: Place, hour: number): boolean =>
	p.does === 'sit' && !p.free && hour < 20 && luck(p.seed, 17) < CHILDREN;
/** Whether somebody is there at this hour. */
export const isThere = (p: Place, hour: number): boolean =>
	!p.free &&
	(p.does === 'sit' || p.does === 'stand' || p.does === 'queue'
		? p.rank < fullAt(hour)
		: hour > 9 && hour < 23.8);

/** Rounds the waitresses walk with their glasses: closed ways along the aisles, bar and all. */
export function roundsOf(h: Hall): Pt[][] {
	const [, front, back] = h.aisles as [Area, Area, Area];
	const mid = (a: Area): number => (a.z0 + a.z1) / 2;
	const cross = h.aisles.slice(3).filter((a) => a.x0 < 0 && a.x1 > 0);
	const lines = [mid(front), ...cross.map(mid), mid(back)].sort((p, q) => q - p);
	const side = h.edge - 1.5;
	return [-1, 1].flatMap((s) =>
		lines.slice(1).map((z, i): Pt[] => {
			const top = lines[i]!;
			// Up again in the middle, round the bandstand where that is in the way.
			const up = round(h, s).filter((at) => at[1] > z + 0.3 && at[1] < top - 0.3);
			return [
				[s * middleAt(h, top), top],
				[s * side, top],
				[s * side, z],
				[s * middleAt(h, z), z],
				...up.reverse()
			];
		})
	);
}
