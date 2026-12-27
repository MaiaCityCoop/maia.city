// Everything the map knows of the five stations, put together: platforms moved to the rails they
// serve, floors, stairs and the ways to the street.
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { within } from '../../city/outlines';
import { Line, spot } from '../../engine/under/line';
import { EDGE, FOLDERS, type Folder, type Place, PLACES, RISE } from '../../engine/under/places';
import type { Floor, Hall, Plan, Rail } from '../../engine/under/plan';
import { polygonsOf, rows } from '../source';
import { LEVELS } from './levels';
import { floorsOf, plainFloor } from './floors';
import { flightsOf, mappedFlights, type Stood } from './stairs';
import { dig } from './wells';
import type { Track } from './tracks';

type Platform = { level: number; rings: Pt[][] };

let mapped: Platform[] | undefined;
function platforms(): Platform[] {
	mapped ??= rows('infrastructure')
		.filter((r) => r.class === 'platform')
		.flatMap((r) => {
			const level = Number((r.source_tags as Record<string, string> | null)?.level ?? NaN);
			if (!(level < 0)) return [];
			return polygonsOf(r.geometry).map((rings) => ({ level, rings }));
		});
	return mapped;
}

const middle = (ring: readonly Pt[]): Pt => {
	const xs = ring.map((p) => p[0]);
	const zs = ring.map((p) => p[1]);
	return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
};

/** Corners every two metres, so that an edge can follow a bent track. */
function dense(ring: readonly Pt[]): Pt[] {
	return ring.flatMap((a, i): Pt[] => {
		const b = ring[(i + 1) % ring.length]!;
		const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
		return Array.from(
			{ length: n },
			(_, k): Pt => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
		);
	});
}

/** Moves the edge along the track to where a train leaves the right gap. */
function snapped(ring: readonly Pt[], lines: Line[], edge: number): Pt[] {
	const at = spot();
	const moved = dense(ring).map((p): Pt => {
		for (const line of lines) {
			const hit = line.nearest(...p);
			if (hit.off > 4.2) continue;
			const { x, z, dx, dz } = line.read(hit.at, at);
			const side = (hit.right ? 1 : -1) * edge;
			const flat = Math.hypot(dx, dz);
			return [x - (dz / flat) * side, z + (dx / flat) * side];
		}
		return p;
	});
	return fewer(moved);
}

/** Leaves out corners as long as no edge moves by more than a centimetre. */
function fewer(ring: readonly Pt[]): Pt[] {
	const out: Pt[] = [ring[0]!];
	let from = 0;
	for (let to = 2; to <= ring.length; to++) {
		const [a, b] = [ring[from]!, ring[to % ring.length]!];
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const long = Math.hypot(dx, dz) || 1;
		const strays = ring
			.slice(from + 1, to)
			.some((p) => Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / long > 0.01);
		if (!strays && to - from < 40) continue;
		from = to - 1;
		out.push(ring[from]!);
	}
	return out;
}

/** How many metres of a platform lie right beside a track, and on which side of it. */
function beside(line: Line, at: number, ring: readonly Pt[]): { left: number; right: number } {
	const out = { left: 0, right: 0 };
	const here = spot();
	for (let s = at - 100; s <= at + 100; s += 4) {
		const { x, z, dx, dz } = line.read(s, here);
		for (const side of [-1, 1] as const)
			if ([2.6, 3.2].some((d) => within(ring as Pt[], x - dz * d * side, z + dx * d * side)))
				out[side < 0 ? 'left' : 'right'] += 4;
	}
	return out;
}

/** Of two platforms one is for getting off: the outer ones of the two "Spanish" stations. */
const OUT: Record<string, 'left' | 'right'> = {
	's-east karlsplatz-s': 'right',
	's-west karlsplatz-s': 'right',
	's-east hauptbahnhof-s': 'right',
	's-west hauptbahnhof-s': 'right',
	's-east marienplatz-s1': 'right',
	's-west marienplatz-s2': 'left'
};

type Served = { track: Track; at: number; line: Line };

/** A platform the map lacks: as at the next stations it fills the room between both tracks. */
function between({ key, level, system }: Place, served: Served[]): Platform {
	const [one, two] = served;
	if (!one || !two) throw new Error(`the map has no platform at ${key}`);
	const [a, b] = [spot(), spot()];
	const sides: Pt[][] = [[], []];
	for (let s = one.at - 60; s <= one.at + 60; s += 4) {
		one.line.read(s, a);
		two.line.read(two.line.nearest(a.x, a.z).at, b);
		const wide = Math.hypot(b.x - a.x, b.z - a.z);
		const t = EDGE[system] / wide;
		sides[0]!.push([a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]);
		sides[1]!.push([b.x + (a.x - b.x) * t, b.z + (a.z - b.z) * t]);
	}
	return { level, rings: [[...sides[0]!, ...sides[1]!.reverse()]] };
}

/** Where along the track its own platforms begin and end. */
function reaches({ line, at }: Served, own: Platform[]): [number, number] {
	const all = own.flatMap((p) => dense(p.rings[0]!)).map((q) => line.nearest(...q));
	const near = all.filter((h) => Math.abs(h.at - at) < 220 && h.off < 4.2).map((h) => h.at);
	return near.length ? [Math.min(...near), Math.max(...near)] : [at - 60, at + 60];
}

/** The platforms of one station and the tracks beside them. */
export function hallOf(place: Place, tracks: Track[]): Hall {
	const stopsOf = (t: Track) =>
		t.stops
			.filter((s) => s.station === place.key)
			.map((s): Served => ({ track: t, at: s.at, line: new Line(t.data) }));
	const spots = [spot(), spot()] as const;
	/** Whether it stands here on the very rails of the track it runs along. */
	const lent = ({ track, line, at }: Served) =>
		tracks
			.filter((t) => t.name === track.along)
			.flatMap(stopsOf)
			.some((o) => {
				const [a, b] = [line.read(at, spots[0]), o.line.read(o.at, spots[1])];
				return o.line.nearest(a.x, a.z).off < 1 && Math.hypot(a.x - b.x, a.z - b.z) < 30;
			});
	const served = tracks.flatMap(stopsOf).filter((s) => !lent(s));
	const reach = ({ line, at }: Served, p: Platform) => beside(line, at, p.rings[0]!);
	const mapped = platforms().filter(
		(p) =>
			p.level === place.level && served.some((s) => Math.max(...Object.values(reach(s, p))) > 60)
	);
	const found = mapped.length ? mapped : [between(place, served)];
	const rails = served.map((s): Rail => {
		const own = found.filter((p) => Math.max(...Object.values(reach(s, p))) > 60);
		const out = OUT[`${s.track.name} ${place.key}`];
		const [from, to] = reaches(s, own);
		return {
			track: s.track.name,
			at: (from + to) / 2,
			from,
			to,
			left: own.some((p) => reach(s, p).left > 60),
			right: own.some((p) => reach(s, p).right > 60),
			...(out && { out })
		};
	});
	const lines = served.map((s) => s.line);
	const first = served[0]!;
	const ends = found.flatMap((p) => p.rings[0]!.map((q) => first.line.nearest(...q).at));
	return {
		place: place.key,
		title: place.title,
		system: place.system,
		y: first.line.read(rails[0]!.at, spot()).y + RISE[place.system],
		platforms: found.map(({ rings: [ring, ...holes] }) => ({
			ring: snapped(ring!, lines, EDGE[place.system]),
			holes
		})),
		rails,
		long: ends.length ? Math.round(Math.max(...ends) - Math.min(...ends)) : 0
	};
}

const levelOf = (hall: Hall) => PLACES.find((p) => p.key === hall.place)!;

function planOf(
	folder: Folder,
	halls: Hall[],
	tracks: Track[],
	ground: HeightAt,
	indoors: (p: Pt) => boolean
): { plan: Plan; floors: Floor[] } {
	const levels = LEVELS[folder];
	const centre = middle(halls.flatMap((h) => h.platforms.flatMap((p) => p.ring)));
	const stood: Stood[] = halls.flatMap((h) =>
		h.platforms.map((p) => ({ level: levelOf(h).level, ring: p.ring }))
	);
	const raw = mappedFlights(levels, stood);
	// The floors lie level under a street that does not: measured from the mean of its ways in.
	const tops = raw.filter((f) => f.to === 0).map((f) => ground(...f.b));
	const street = tops.reduce((sum, v) => sum + v, 0) / tops.length;
	const y = (level: number) => {
		const depth = levels.depth[level]!;
		const hall = halls.find((h) => levelOf(h).level === level || levelOf(h).depth === depth);
		return hall?.y ?? street - depth;
	};
	const flights = flightsOf(raw, y, (p) => ground(...p));
	const floors = floorsOf(folder, halls, flights, y, tracks);
	const rail = halls.toSorted((a, b) => b.long - a.long)[0]!.rails[0]!;
	const track = tracks.find((t) => t.name === rail.track)!;
	const { dx, dz } = new Line(track.data).read(rail.at, spot());
	const plan: Plan = {
		folder,
		title: halls[0]!.title,
		centre,
		heading: Math.round((Math.atan2(dx, -dz) * 1800) / Math.PI) / 10,
		street,
		flights,
		...dig(folder, flights, floors, indoors)
	};
	return { plan, floors };
}

export function bakeStations(tracks: Track[], ground: HeightAt, indoors: (p: Pt) => boolean) {
	const halls = PLACES.map((p) => hallOf(p, tracks));
	const dug = FOLDERS.map((folder) =>
		planOf(
			folder,
			halls.filter((h) => levelOf(h).folder === folder),
			tracks,
			ground,
			indoors
		)
	);
	const plain = halls.filter((h) => !levelOf(h).folder).map((h) => plainFloor(h, tracks));
	return {
		halls,
		plans: dug.map((d) => d.plan),
		floors: [...dug.flatMap((d) => d.floors), ...plain]
	};
}
