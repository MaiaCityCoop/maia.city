// The opening a way needs in a wall: which part of the wall it takes, and how high it is there.
// Walls (facades/bodies.ts), the ground floor's pieces (facades/foot.ts) and the gateway itself all
// ask here, so what one leaves open the other fills to the centimetre.
import type { Pt } from '../../../city/geo';
import { ceilingAt, chance, onWay, type WayIn } from '../plan';

type Wall = { ax: number; az: number; bx: number; bz: number; length: number };
/** Part of a wall, in metres from its corner a; `across` is where its two ends lie in the way, in
 * metres right of the middle. */
export type Opening = {
	way: WayIn;
	from: number;
	to: number;
	across: readonly [number, number];
	/** Metres in from the street's mouth. */
	at: number;
};

/** How far before and behind its mouths a way still cuts: a wall is never quite straight. */
const OVER = 0.45;

/** What a way takes from a wall, or null where it does not cross it. */
export function openingIn(way: WayIn, wall: Wall): Opening | null {
	const a = onWay(way, wall.ax, wall.az);
	const b = onWay(way, wall.bx, wall.bz);
	let [k0, k1] = [0, 1];
	for (const [p, q, low, high] of [
		[a[0], b[0], -OVER, way.length + OVER],
		[a[1], b[1], -way.wide / 2, way.wide / 2]
	] as const) {
		const d = q - p;
		if (Math.abs(d) < 1e-6) {
			if (p < low || p > high) return null;
			continue;
		}
		const [u, v] = [(low - p) / d, (high - p) / d];
		k0 = Math.max(k0, Math.min(u, v));
		k1 = Math.min(k1, Math.max(u, v));
	}
	if ((k1 - k0) * wall.length < 0.03) return null;
	const across = (k: number) => a[1] + (b[1] - a[1]) * k;
	return {
		way,
		from: k0 * wall.length,
		to: k1 * wall.length,
		across: [across(k0), across(k1)],
		at: a[0] + (b[0] - a[0]) * ((k0 + k1) / 2)
	};
}

/** How wide the frame round a mouth is, by the make of its house; end 0 is the street's, 1 the
 * yard's. The wall over the gateway starts where it ends. */
export function rimOf(style: string | undefined, way: Pick<WayIn, 'seed'>, end: 0 | 1): number {
	if (style === 'rich' || style === 'plain' || style === 'brick')
		return end ? 0.15 : chance(way, 15) < 0.55 ? 0.3 : 0.24;
	if (style === 'stone' || style === 'glass') return 0.09;
	return end ? 0.12 : 0.17;
}

/** How deep the frame's jamb reaches into the way, where it narrows the passage a little. */
export const jambOf = ({ length }: Pick<WayIn, 'length'>): number => Math.min(0.46, length * 0.2);

/** Into how many straight pieces a vault's line is broken. */
export const ARC = 14;
/** The line of a way's ceiling from left to right: metres right of the middle, height. */
export function ceilingLine(way: WayIn): Pt[] {
	const half = way.wide / 2;
	if (way.kind !== 'vault') return [-half, half].map((s): Pt => [s, ceilingAt(way, s)]);
	return Array.from({ length: ARC + 1 }, (_, i): Pt => {
		const s = -Math.cos((Math.PI * i) / ARC) * half;
		return [s, ceilingAt(way, s)];
	});
}

/** The upper edge of an opening, from its start to its end: metres along the wall, height. */
export function edgeOf({ way, from, to, across: [s0, s1] }: Opening): Pt[] {
	const line = ceilingLine(way);
	const heightAt = (s: number) => {
		const i = Math.min(
			Math.max(
				line.findIndex(([x]) => x >= s - 1e-9),
				1
			),
			line.length - 1
		);
		const [[a, p], [b, q]] = [line[i - 1]!, line[i]!];
		return p + ((q - p) * Math.min(Math.max(s - a, 0), b - a)) / (b - a);
	};
	const flat = Math.abs(s1 - s0) < 1e-6;
	const inner = flat ? [] : line.map(([s]) => (s - s0) / (s1 - s0)).filter((k) => k > 0 && k < 1);
	return [0, ...inner.sort((a, b) => a - b), 1].map(
		(k): Pt => [from + (to - from) * k, heightAt(s0 + (s1 - s0) * k)]
	);
}
