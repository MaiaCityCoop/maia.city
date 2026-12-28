// The ways through the gates. The map draws a gate as solid walls, so a walker would stop at the
// arch; here the outline under each arch is cut open.
import type { Outline, Ring } from '../../city/outlines';
import { breach, edgesOf } from '../yards/breach';
import { joined, openYards } from '../yards/open';
import type { WayIn } from '../yards/plan';
import { FAMOUS_WAYS } from './famous/ways';
import type { V2 } from './kit/clay';
import type { Way } from './kit/fort';
import { altesWays } from './models/altes-rathaus';
import { isarWays } from './models/isartor';
import { karlWays } from './models/karlstor';
import { dianaWays } from './models/markt';
import { rathausWays } from './models/rathaus-ways';
import { sendWays } from './models/sendlinger';
import { siegesWays } from './models/siegestor';
import { bodiesByName, replaced } from './replaced';

export const WAYS: Record<string, readonly Way[]> = {
	'Altes Rathaus': altesWays,
	'Neues Rathaus': rathausWays,
	Isartor: isarWays,
	'Sendlinger Tor': sendWays,
	Karlstor: karlWays,
	Dianatempel: dianaWays,
	Siegestor: siegesWays,
	...FAMOUS_WAYS
};

type Side = (p: V2) => number;

/** The part of a ring where `side` is not negative. */
function keep(ring: Ring, side: Side): Ring {
	const out: Ring = [];
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % ring.length]!;
		const [p, q] = [side(a), side(b)];
		if (p >= 0) out.push(a);
		if (p >= 0 === q >= 0) return;
		const t = p / (p - q);
		out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
	});
	return out;
}

/** The part of a ring that lies in a way: what has to go, or what hangs over it. */
export function within({ from, to, wide }: Way, ring: Ring): Ring {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
	const on: Side = ([x, z]) => (x - from[0]) * ux + (z - from[1]) * uz;
	const off: Side = ([x, z]) => (z - from[1]) * ux - (x - from[0]) * uz;
	const sides: Side[] = [
		(p) => wide / 2 - off(p),
		(p) => off(p) + wide / 2,
		on,
		(p) => length - on(p)
	];
	return sides.reduce((part, side) => keep(part, side), ring);
}

/** The ring without the strip from `from` to `to`: up to four parts, joined by lines of no width. */
export function cut(ring: Ring, { from, to, wide }: Way): Ring {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
	const on: Side = ([x, z]) => (x - from[0]) * ux + (z - from[1]) * uz;
	const off: Side = ([x, z]) => (z - from[1]) * ux - (x - from[0]) * uz;
	const half = wide / 2;
	const strip = keep(
		keep(ring, (p) => half - off(p)),
		(p) => off(p) + half
	);
	if (keep(keep(strip, on), (p) => length - on(p)).length < 3) return ring;
	const parts = [
		keep(ring, (p) => off(p) - half),
		keep(ring, (p) => -half - off(p)),
		keep(strip, (p) => -on(p)),
		keep(strip, (p) => on(p) - length)
	].filter((part) => part.length > 2);
	// Every part is closed, then the line goes back to the first corner of all the same way it came.
	const [first] = parts[0] ?? [];
	// Nothing left: a ring of no size, because others read the first corner of every outline.
	if (!first) return [ring[0]!, ring[0]!, ring[0]!];
	return parts.flatMap((part, i) => (i ? [...part, part[0]!, first] : [...part, first]));
}

/** Cuts ways through one body; its courts become part of its line, or they would stay solid. */
export function enter(body: Outline, ways: readonly Way[]): void {
	// The line runs over places where no wall is, so the walls are kept beside it.
	let walls = edgesOf([body.ring, ...(body.holes ?? [])]);
	body.ring = joined(body.ring, body.holes ?? []);
	body.holes = undefined;
	for (const { from, to, wide, over = 0 } of ways) {
		const k = over / Math.hypot(to[0] - from[0], to[1] - from[1]);
		const [dx, dz] = [(to[0] - from[0]) * k, (to[1] - from[1]) * k];
		const [a, b]: [V2, V2] = [
			[from[0] - dx, from[1] - dz],
			[to[0] + dx, to[1] + dz]
		];
		body.ring = cut(body.ring, { from: a, to: b, wide });
		const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const dir = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
		walls = breach(walls, { from: a, to: b, dir, length, wide } as WayIn, 0).left;
	}
	body.walls = walls;
}

/** Opens the arches in the outlines themselves, so whoever asks them later can walk through; the
 * ways into the yards behind the houses too. */
export function openPassages(list: readonly Outline[]): void {
	const steps = openingPassages(list);
	while (!steps.next().done);
}
/** The same in small steps, for a page somebody looks at: all of it at once is a long frame. */
export function* openingPassages(list: readonly Outline[]): Generator<void, void> {
	const whole = replaced(list);
	yield;
	const bodies = bodiesByName(list);
	for (const [name, ways] of Object.entries(WAYS)) {
		yield;
		for (const body of bodies.get(name) ?? []) enter(body, ways);
	}
	yield* openYards(list, whole);
}
