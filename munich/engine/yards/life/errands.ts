// Whoever lives in a yard goes out through its gateway and comes home again: out of the back door,
// through the yard and the gateway to the pavement, some steps along it, and back. In between they
// are up in the house for some minutes, behind the wall. Each is a closed lap like all others in
// the city (people/loops.ts), so the same second shows the same picture.
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { chance } from '../../people/random';
import type { Loop, Ways } from '../../people/loops';
import { chance as chanceOf, floorAt, onWay, placeIn, type WayIn } from '../plan';
import type { Clear } from './clear';
import { before, type Door, straight, within } from './doors';

/** Metres between two samples of a lap; half the breadth of the lane; how deep behind the wall. */
const STEP = 0.8;
export const SIDE = 0.24;
export const BEHIND = 0.9;
/** Samples somebody is up in the house: three to four minutes. */
const HOME = [230, 360] as const;
/** Samples of a lap at least: whoever is out comes home after the light has gone out again. */
const LEAST = 375;
/** Metres along the pavement one goes at most, and at least, to be worth it. */
const ALONG = [16, 12, 8, 5] as const;

/** Some steps along the house on whichever side there is room; else one turns before the gate. */
function outside(way: WayIn, clear: Clear): Pt[] {
	const first = chanceOf(way, 51) < 0.5 ? 1 : -1;
	const start = placeIn(way, -1.6, 0);
	const free = (x: number, z: number) => clear(x, z, 0.5);
	for (const far of ALONG)
		for (const side of [first, -first]) {
			const end = placeIn(way, -1.6, side * far);
			if (straight(free, placeIn(way, -1.6, side * 1.2), end))
				return [placeIn(way, -0.9, 0), start, end];
		}
	return [placeIn(way, -1.8, 0)];
}

/** Evenly spaced along a line, both ends included. */
export function spaced(line: readonly Pt[], step = STEP): Pt[] {
	const out: Pt[] = [line[0]!];
	let left = step;
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		for (; left <= long; left += step) {
			const k = left / long;
			out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
		}
		left -= long;
	}
	return out;
}

/** Nobody turns on the spot at a corner: the bends of a line are drawn out over some steps. */
function soft(line: Pt[]): Pt[] {
	let out = line;
	for (let pass = 0; pass < 2; pass++)
		out = out.map((p, i) => {
			const [a, b] = [out[i - 1], out[i + 1]];
			return a && b ? [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4] : p;
		});
	return out;
}

/** The lap of a door's residents, and the metres along it at which they are home again. */
export type Errand = { loop: Loop; home: number };
export function errand(ways: Ways, door: Door, clear: Clear, height: HeightAt): Errand {
	const { way, at, out } = door;
	const home: Pt = [at[0] - out[0] * BEHIND, at[1] - out[1] * BEHIND];
	const corners = [home, at, before(door), within(way), way.to, way.from, ...outside(way, clear)];
	const there = soft(spaced(corners));
	const lap = [...there, ...there.slice(1, -1).reverse()];
	const rest = Math.round(HOME[0] + (HOME[1] - HOME[0]) * chanceOf(way, 52));
	const up = Math.max(rest, LEAST - lap.length);
	const all = [...lap, ...Array.from({ length: up }, () => home)];
	// A lap lasts whole seconds, so that whatever follows it never drifts away (light.ts).
	const long = all.length * STEP;
	const pace = long / Math.round(long / (1.14 + 0.3 * chance(way.id, 53)));
	const loop: Loop = {
		...{ start: ways.at.length / 4, count: all.length, step: STEP, place: 'yard', gates: [] },
		...{ pace, name: 'yard', pairs: false },
		minX: Math.min(...all.map((p) => p[0])),
		minZ: Math.min(...all.map((p) => p[1])),
		maxX: Math.max(...all.map((p) => p[0])),
		maxZ: Math.max(...all.map((p) => p[1]))
	};
	all.forEach((p, i) => {
		// Up in the house they already look the way they will come out; where they turn, aside.
		const [a, b] =
			i >= lap.length || !i
				? [home, at]
				: i === there.length - 1
					? [[0, 0] as Pt, [all[i - 1]![1] - p[1], p[0] - all[i - 1]![0]] as Pt]
					: [all[i - 1]!, all[(i + 1) % all.length]!];
		const [t, s] = onWay(way, ...p);
		const under = t > 0 && t < way.length && Math.abs(s) < way.wide;
		const inside = i >= lap.length || !i;
		const y = under ? floorAt(way, t) : inside ? door.sill : height(...p);
		ways.at.push(p[0], y, p[1], Math.atan2(b[0] - a[0], -(b[1] - a[1])));
	});
	ways.loops.push(loop);
	return { loop, home: lap.length * STEP };
}
