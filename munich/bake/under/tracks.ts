// From the mapped rails to tracks a train can run on: corners rounded, heights solved between the
// depths of the stations, and a lean into every curve.
import type { HeightAt } from '../../city/height';
import type { Pt } from '../../city/geo';
import { STEP } from '../../engine/under/line';
import { placeOf, RISE, TRAIN } from '../../engine/under/places';
import { smoothest } from './band';
import { mapped, Rails } from './graph';
import { BEYOND, ROUTES, type Route } from './routes';

export type Stop = {
	station: string;
	/** Metres along the track to the middle of the platform. */
	at: number;
};
export type Track = {
	name: string;
	system: 'u' | 's';
	stops: Stop[];
	/** x, y, z in metres and the lean in radians, one every STEP metres. */
	data: Float32Array;
	/** The track whose rails it shares until the two part. */
	along?: string;
};

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Points every STEP metres; what is left over at the end is cut off. */
function even(line: readonly Pt[]): Pt[] {
	const out: Pt[] = [line[0]!];
	let [i, start, next] = [1, 0, STEP];
	while (i < line.length) {
		const d = dist(line[i - 1]!, line[i]!);
		if (start + d < next) {
			start += d;
			i++;
			continue;
		}
		const t = (next - start) / d;
		const [a, b] = [line[i - 1]!, line[i]!];
		out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
		next += STEP;
	}
	return out;
}

function nearest(line: readonly Pt[], p: Pt): { i: number; off: number } {
	let best = { i: 0, off: Infinity };
	line.forEach((q, i) => {
		const off = dist(p, q);
		if (off < best.off) best = { i, off };
	});
	return best;
}

/** How hard the line is held to the map: a bend is spread over about `metres`. */
const hold = (metres: number) => (STEP / metres) ** 4;

function rounded(route: Route, rails: Rails): Pt[] {
	const { vias, system } = route;
	const raw: Pt[] = [];
	for (let i = 1; i < vias.length; i++) raw.push(...rails.way(vias[i - 1]!.at, vias[i]!.at));
	const on = rails.beyond(raw, BEYOND[system]);
	const back = rails.beyond([...raw].reverse(), BEYOND[system]);
	const whole = [...back.reverse(), ...raw, ...on].filter(
		(p, i, all) => !i || dist(p, all[i - 1]!) > 0.01
	);
	const line = even(whole);
	const stops = vias.map((v) => nearest(line, v.at).i);
	// Beside a platform the map is exact to a hand; between stations a corner is a mapper's hurry.
	const near = (TRAIN[system] / 2 + 10) / STEP;
	const w = line.map((_, i) => hold(stops.some((s) => Math.abs(s - i) < near) ? 14 : 38));
	w[0] = w[line.length - 1] = 1;
	const xs = smoothest(
		line.map((p) => p[0]),
		w
	);
	const zs = smoothest(
		line.map((p) => p[1]),
		w
	);
	return even(line.map((_, i): Pt => [xs[i]!, zs[i]!]));
}

/** A height that is given: rail level at a place, over some metres of track. */
type Pin = { at: Pt; y: number; half: number };

/** The network's lowest place: about 36 m under the street between Karlsplatz and Odeonsplatz. */
export const DEEP: Record<string, { at: Pt; depth: number }[]> = {
	'u45-east': [{ at: [-280, -500], depth: 34.6 }],
	'u45-west': [
		{ at: [-280, -520], depth: 34.6 },
		// East of Max-Weber-Platz the U5 comes in over the U4, as the map's levels say.
		{ at: [1911, 191], depth: 21.8 }
	],
	'u4-east': [{ at: [1911, 191], depth: 27.6 }],
	// North of the main station the U1 has to get past the U2. The map does not say which goes below.
	'u17-north': [{ at: [-989, -660], depth: 19.8 }],
	'u28-south': [{ at: [-985, -678], depth: 13.7 }],
	'u28-north': [{ at: [-992, -642], depth: 13.7 }],
	// Under the bed of the Isar, which is dug nine metres into the city beside the museum's island.
	's-east': [
		{ at: [782, 533], depth: 15.1 },
		{ at: [985, 640], depth: 19.5 }
	],
	's-west': [
		{ at: [782, 522], depth: 15.1 },
		{ at: [985, 640], depth: 19.5 }
	]
};

/** Both tracks of a station lie on one level, that of the first one baked. */
const levels = new Map<string, number>();

function levelOf(station: string, at: Pt, ground: HeightAt): number {
	const known = levels.get(station);
	if (known !== undefined) return known;
	const { depth, system } = placeOf(station);
	const y = ground(...at) - depth - RISE[system];
	levels.set(station, y);
	return y;
}

function heights(route: Route, line: Pt[], ground: HeightAt, twin?: Track): Float64Array {
	const { system, vias } = route;
	const y = new Float64Array(line.length);
	const w = new Float64Array(line.length).fill(1e-7);
	const pin = ({ at, y: high, half }: Pin) => {
		const { i } = nearest(line, at);
		const n = Math.round(half / STEP);
		for (let k = Math.max(i - n, 0); k <= Math.min(i + n, line.length - 1); k++) {
			y[k] = high;
			w[k] = 1;
		}
	};
	line.forEach(([x, z], i) => {
		y[i] = ground(x, z) - 18;
	});
	for (const { station, at } of vias) {
		pin({ at, y: levelOf(station, at, ground), half: TRAIN[system] / 2 + 6 });
	}
	for (const { at, depth } of DEEP[route.name] ?? [])
		pin({ at, y: ground(...at) - depth, half: 4 });
	// Two lines that share a tunnel share its rails, height and all.
	if (twin) {
		const n = twin.data.length / 4;
		const beside = line.map((p) => {
			for (let k = 0; k < n; k++)
				if (dist(p, [twin.data[k * 4]!, twin.data[k * 4 + 2]!]) < STEP / 2 + 0.1) return k;
			return -1;
		});
		line.forEach((_, i) => {
			// Where they only cross, a few samples meet; where they share, all around do too.
			if ([-6, 0, 6].some((d) => (beside[i + d] ?? 0) < 0)) return;
			y[i] = twin.data[beside[i]! * 4 + 1]!;
			w[i] = 1;
		});
	}
	return smoothest(y, w);
}

/** The lean for a train at 55 km/h, two thirds of what would balance the curve, none at platforms. */
function leans(line: Pt[], stops: number[], system: 'u' | 's'): Float64Array {
	const flat = (TRAIN[system] / 2 + 20) / STEP;
	const raw = line.map((p, i) => {
		const [a, b] = [line[i - 2], line[i + 2]];
		if (!a || !b || stops.some((s) => Math.abs(s - i) < flat)) return 0;
		const [ux, uz, vx, vz] = [p[0] - a[0], p[1] - a[1], b[0] - p[0], b[1] - p[1]];
		const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
		return Math.min(Math.max(((turn / (2 * STEP)) * 15.3 ** 2 * 0.66) / 9.81, -0.09), 0.09);
	});
	return smoothest(
		raw,
		raw.map(() => hold(14))
	);
}

export function bakeTracks(ground: HeightAt): Track[] {
	levels.clear();
	const rails = { u: new Rails(mapped(['subway'])), s: new Rails(mapped(['standard_gauge'])) };
	const out: Track[] = [];
	for (const route of ROUTES) {
		const line = rounded(route, rails[route.system]);
		const twin = out.find(
			(t) => t.name === (route.along ?? route.name.replace('u17', 'u28')) && t.name !== route.name
		);
		const y = heights(route, line, ground, twin);
		const stops = route.vias.map((v) => nearest(line, v.at).i);
		const lean = leans(line, stops, route.system);
		const data = new Float32Array(line.length * 4);
		line.forEach(([x, z], i) => data.set([x, y[i]!, z, lean[i]!], i * 4));
		out.push({
			name: route.name,
			system: route.system,
			stops: route.vias.map(({ station }, i) => ({ station, at: stops[i]! * STEP })),
			...(route.along && { along: route.along }),
			data
		});
	}
	return out;
}
