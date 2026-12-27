// The ways through the gates. The map draws a gate as solid walls, so a walker would stop at the
// arch; here the outline under each arch is cut open.
import type { Outline, Ring } from '../../city/outlines';
import type { V2 } from './kit/clay';
import type { Way } from './kit/fort';
import { altesWays } from './models/altes-rathaus';
import { isarWays } from './models/isartor';
import { karlWays } from './models/karlstor';
import { dianaWays } from './models/markt';
import { sendWays } from './models/sendlinger';
import { siegesWays } from './models/siegestor';
import { bodiesOf, replaced } from './replaced';

export const WAYS: Record<string, readonly Way[]> = {
	'Altes Rathaus': altesWays,
	Isartor: isarWays,
	'Sendlinger Tor': sendWays,
	Karlstor: karlWays,
	Dianatempel: dianaWays,
	Siegestor: siegesWays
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

/** Opens the arches in the outlines themselves, so whoever asks them later can walk through. */
export function openPassages(list: readonly Outline[]): void {
	replaced(list);
	for (const [name, ways] of Object.entries(WAYS))
		for (const body of bodiesOf(name, list))
			for (const way of ways) body.ring = cut(body.ring, way);
}
