// Bakes what lies under the streets into assets/under.bin. The same map gives the same bytes.
//
//   bun munich/bake/under/index.ts          all of it
//   bun munich/bake/under/index.ts times    only the timetable, when a new one has arrived
//   bun munich/bake/under/index.ts ends     tracks that lead further than before, and their new
//                                           stations; the five one can walk into stay as they are
//   bun munich/bake/under/index.ts low      the main line deeper under the river, stations as they are
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Pt } from '../../city/geo';
import { heightField, type HeightMeta } from '../../city/height';
import { readOutlines, Walls } from '../../city/outlines';
import { pack, unpack } from '../../city/pack';
import { packTrack, readWays, type UnderMeta } from '../../engine/under/data';
import { PLACES } from '../../engine/under/places';
import { Line, spot } from '../../engine/under/line';
import type { Hall } from '../../engine/under/plan';
import { plainFloor } from './floors';
import { shared, spliced, sunk } from './longer';
import { bakeMouths } from './mouths';
import { bakeStations, hallOf } from './stations';
import { bakeTimes } from './timetable';
import { bakeTracks, type Track } from './tracks';

const ASSETS = new URL('../../assets/', import.meta.url).pathname;

function read<M>(name: string) {
	const plain = gunzipSync(readFileSync(`${ASSETS}${name}.bin`));
	return unpack<M>(new Uint8Array(plain).buffer);
}

/** Centimetres are enough for walls and stairs, and keep the file small. */
const tidy = (_: string, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

export function bakeUnder(): void {
	const terrain = read<HeightMeta>('terrain');
	const ground = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
	const walls = new Walls(readOutlines(read('buildings').arrays));
	const tracks = bakeTracks(ground);
	const indoors = (p: Pt) => walls.blocks(p[0], p[1], 0);
	const { halls, plans, floors } = bakeStations(tracks, ground, indoors);
	const { times, calls } = bakeTimes();
	const mouths = bakeMouths(times.stations, plans, ground, indoors);
	const meta: UnderMeta = {
		...{ tracks: told(tracks, halls, times.lines), halls, plans, floors, mouths, times }
	};
	save(new Int32Array(tracks.flatMap((t) => [...packTrack(t.data)])), calls, meta);
}

/** The lines at a track's platforms: its own, and those of a track that runs along it. */
const company = (tracks: readonly Pick<Track, 'name' | 'along'>[], lines: string[][], i: number) =>
	[...new Set(lines.filter((_, k) => k === i || tracks[k]!.along === tracks[i]!.name).flat())]
		.sort()
		.join(' ');

/** What the file says of each track. A train stops at the middle of the platform. */
function told(tracks: Track[], halls: Hall[], lines: string[][]): UnderMeta['tracks'] {
	return tracks.map(({ data, stops, ...rest }, i) => {
		const own = { ...rest, lines: company(tracks, lines, i), count: data.length / 4 };
		const twin = tracks.find((t) => t.name === rest.along);
		return {
			...own,
			stops: stops.map(({ station, at }) => {
				const rails = halls.find((h) => h.place === station)!.rails;
				const rail = rails.find((r) => r.track === own.name);
				if (rail || !twin) return { station, at: rail?.at ?? at };
				const lent = rails.find((r) => r.track === twin.name)!;
				const { x, z } = new Line(twin.data).read(lent.at, spot());
				return { station, at: new Line(data).nearest(x, z).at };
			})
		};
	});
}

/** Lays the tracks of routes.ts that lead further than the file's, and keeps what is lit. */
export function bakeEnds(): void {
	const file = read<UnderMeta>('under');
	const old = readWays(file);
	const terrain = read<HeightMeta>('terrain');
	const ground = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
	const by = new Map<string, number>();
	const moved = new Set<string>();
	const tracks: Track[] = [];
	for (const fresh of bakeTracks(ground)) {
		const was = old.tracks.find((t) => t.name === fresh.name);
		const from = was
			? { data: was.line.data, stops: was.stops }
			: tracks.find((t) => t.name === fresh.along);
		if (!from) throw new Error(`${fresh.name} is new: bake all of it`);
		const { track, by: metres } = spliced(fresh, from);
		if (was) by.set(fresh.name, metres);
		const same = shared(track, from);
		for (const { station } of track.stops) if (!same.includes(station)) moved.add(station);
		tracks.push(track);
	}
	const halls = PLACES.map((place): Hall => {
		const was = old.halls.find((h) => h.place === place.key);
		if (!was || (moved.has(place.key) && !place.folder)) return hallOf(place, tracks);
		if (moved.has(place.key)) throw new Error(`${place.title} would have to be lit again`);
		const rails = was.rails.map((r) => {
			const d = by.get(r.track)!;
			return { ...r, at: r.at + d, from: r.from + d, to: r.to + d };
		});
		return { ...was, rails };
	});
	const floors = [
		...old.floors.filter((f) => f.folder),
		...halls.flatMap((h) => {
			const was = old.floors.find((f) => f.name === h.place);
			const dug = PLACES.find((p) => p.key === h.place)!.folder;
			return dug ? [] : [was && !moved.has(h.place) ? was : plainFloor(h, tracks)];
		})
	];
	const { times, calls } = bakeTimes();
	const meta: UnderMeta = {
		...{ tracks: told(tracks, halls, times.lines), halls, plans: old.plans, floors },
		...{ mouths: mouthsOf(old, times), times }
	};
	save(new Int32Array(tracks.flatMap((t) => [...packTrack(t.data)])), calls, meta);
}

/** The ways in as they are; a new timetable may have its stations in another order. */
function mouthsOf(old: UnderMeta, { stations }: UnderMeta['times']): UnderMeta['mouths'] {
	return old.mouths.flatMap((m) => {
		const { title } = old.times.stations[m.station]!;
		const station = stations.findIndex((s) => s.title === title);
		return station < 0 ? [] : [{ ...m, station }];
	});
}

function save(steps: Int32Array, calls: Uint16Array, meta: UnderMeta): void {
	const plain = JSON.parse(JSON.stringify(meta, tidy)) as object;
	const file = gzipSync(pack({ steps, calls }, plain), { level: 9 });
	writeFileSync(`${ASSETS}under.bin`, file);
	const trains = calls.length / 4;
	const kb = (file.length / 1024).toFixed(0);
	console.log(
		`under: ${kb} KB, ${meta.tracks.length} tracks, ${trains} trains a day, ${meta.mouths.length} ways in`
	);
}

/** Lays a new timetable over the tunnels as they are. */
export function bakeTrains(): void {
	const { meta, arrays } = read<UnderMeta>('under');
	const { times, calls } = bakeTimes();
	const mouths = mouthsOf(meta, times);
	const tracks = meta.tracks.map((t, i, all) => ({ ...t, lines: company(all, times.lines, i) }));
	save(arrays.steps as Int32Array, calls, { ...meta, tracks, mouths, times });
}

/** Lays the main line lower where the river's bed is dug into the city; its stations stay. */
export function bakeLow(): void {
	const file = read<UnderMeta>('under');
	const terrain = read<HeightMeta>('terrain');
	const ground = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
	const steps = readWays(file).tracks.flatMap(({ line, name, system, stops }) => {
		const track = { name, system, stops, data: line.data };
		return [...packTrack((system === 's' ? sunk(track, ground) : track).data)];
	});
	save(new Int32Array(steps), file.arrays.calls as Uint16Array, file.meta);
}

const MODES: Record<string, () => void> = { times: bakeTrains, ends: bakeEnds, low: bakeLow };
if (import.meta.main) (MODES[process.argv[2] ?? ''] ?? bakeUnder)();
