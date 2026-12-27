// What hangs over one's head in a gateway: arches, beams, pipes, lamps and the bars over the gate.
import type { Soup } from '../../facades/soup';
import { chance, SPRING, type WayIn } from '../plan';
import { type Axes, block, flat, type Rgb, skin } from './frame';
import { ceilingLine, jambOf } from './opening';
import { rod, type V3 } from './rods';
import { washOf } from './shell';
import { HINGE, wingHigh } from './wings';

export type Spot = { soup: Soup; axes: Axes; way: WayIn; half: number };
export const IRON: Rgb = [42, 43, 45];
const ZINC: Rgb = [150, 152, 150];

/** Where the arches under a vault stand, or the beams under a ceiling, in metres from the street. */
export function ribsOf(way: WayIn): number[] {
	const vault = way.kind === 'vault';
	if (vault && chance(way, 43) > 0.6) return [];
	const n = Math.max(Math.round(way.length / (vault ? 3.4 : 1.3)), 1);
	return Array.from({ length: n - 1 }, (_, i) => (way.length * (i + 1)) / n);
}
/** Beams of steel under a flat ceiling, arches of stone under a vault. */
function beams({ soup, axes, way, half }: Spot): void {
	const wash = washOf(way);
	for (const t of ribsOf(way)) {
		const top = Math.max(way.low, way.far) + way.high - (axes.at(t, 0, 0)[1] as number);
		if (way.kind !== 'vault') {
			const made = skin(way, 'passIron', wash, { at: [t, 0, top - 0.1] });
			block(soup, axes, [t - 0.055, t + 0.055], [-half, half], [top - 0.13, top], made, 'lru');
			continue;
		}
		const made = skin(way, 'passStone', wash, { at: [t, 0, top - 0.2] });
		const line = ceilingLine(way).map(
			([s, y]) => [s, y - Math.max(way.low, way.far) - way.high] as const
		);
		for (let k = 1; k < line.length; k++) {
			const [a, b] = [line[k - 1]!, line[k]!];
			const low = ([s, y]: readonly [number, number], by: number, at: number): V3 => [
				at,
				s * (1 - by / half),
				top + y - by * 0.9
			];
			const uv = [
				[0, 0],
				[0.2, 0],
				[0.2, 0.3],
				[0, 0.3]
			] as const;
			const [t0, t1] = [t - 0.16, t + 0.16];
			// Corners share a bent normal here as in the vault, so the arch is round and not in pieces.
			const ids = [
				[a, t0],
				[a, t1],
				[b, t1],
				[b, t0]
			].map((c) => {
				const [spot, at] = c as [readonly [number, number], number];
				const bend = (-spot[0] / half) * 1.1;
				const long = Math.hypot(bend, 1);
				const n = axes.to(0, bend / long, -1 / long);
				return soup.corner(axes.at(...low(spot, 0.07, at)), n, at - t0, spot[0] + 2, made);
			}) as [number, number, number, number];
			soup.triangle(ids[0], ids[1], ids[2]);
			soup.triangle(ids[0], ids[2], ids[3]);
			for (const [at, d] of [
				[t0, -1],
				[t1, 1]
			] as const)
				flat(
					soup,
					axes,
					[low(a, 0.07, at), low(b, 0.07, at), low(b, 0, at), low(a, 0, at)],
					[d, 0, 0],
					made,
					uv
				);
		}
		// Each arch stands on a flat pillar.
		const foot = line[0]![1] + top;
		for (const side of [-1, 1])
			block(
				soup,
				axes,
				[t - 0.16, t + 0.16],
				side > 0 ? [half - 0.07, half] : [-half, -half + 0.07],
				[0, foot],
				made,
				side > 0 ? 'rud' : 'lud'
			);
	}
}

/** Where the pipes on the left wall start behind the gate, and where they come down: before the
 * jamb of the yard's mouth, or they would hang in the opening of a wall that runs at a slant. */
export function pipeRun(axes: Axes): readonly [from: number, to: number] {
	const { way } = axes;
	const half = way.wide / 2;
	return [
		Math.max(axes.end(0, -half), 0) + HINGE + half + 0.15,
		Math.min(axes.end(1, -half), way.length) - jambOf(way) - 0.2
	];
}

/** Water, gas and wires run along the left wall under the ceiling and down at its end. */
function pipes({ soup, axes, way, half }: Spot): void {
	const wash = washOf(way);
	const spring = way.kind === 'vault' ? way.high - way.wide * SPRING - 0.12 : way.high - 0.22;
	const [from, to] = pipeRun(axes);
	if (to - from < 1.5) return;
	const zinc = skin(way, 'passIron', chance(way, 41) < 0.5 ? ZINC : wash, {
		at: [(from + to) / 2, -half + 0.1, spring]
	});
	const side = -1;
	for (const [down, r] of [
		[0, 0.045],
		[0.15, 0.024],
		[0.23, 0.014]
	] as const) {
		if (down && chance(way, 42) < 0.35) continue;
		rod(
			soup,
			axes,
			[from, side * (half - 0.09), spring - down],
			[to, side * (half - 0.09), spring - down],
			r,
			zinc
		);
	}
	rod(soup, axes, [to, side * (half - 0.09), 0], [to, side * (half - 0.09), spring], 0.045, zinc);
	// Clips hold it to the wall, on its way down and along the ceiling.
	const clip = (t: number, y: number) =>
		block(
			soup,
			axes,
			[t - 0.06, t + 0.06],
			[-half, -half + 0.15],
			[y - 0.018, y + 0.018],
			skin(way, 'passIron', IRON, { at: [t, -half + 0.1, y] }),
			'l'
		);
	for (const y of [0.45, spring * 0.62]) clip(to, y);
	for (let t = from + 0.5; t < to - 0.4; t += 2.2) clip(t, spring);
}
const floorIn = (axes: Axes, t: number): number => axes.at(t, 0, 0)[1];

/** The lamps the shader lights the passage by hang where it takes them to be. */
function lamps({ soup, axes, way }: Spot): void {
	const glass = skin(way, 'passLamp', [232, 224, 204]);
	const iron = skin(way, 'passIron', IRON, { at: [way.length / 2, 0, way.high - 0.2] });
	for (const k of way.length > 11 ? [0.28, 0.72] : [0.5]) {
		const t = way.length * k;
		const top = Math.max(way.low, way.far) + way.high - floorIn(axes, t);
		if (way.kind === 'vault') {
			rod(soup, axes, [t, 0, top - 0.2], [t, 0, top], 0.008, iron);
			block(soup, axes, [t - 0.09, t + 0.09], [-0.09, 0.09], [top - 0.46, top - 0.24], glass);
			block(soup, axes, [t - 0.12, t + 0.12], [-0.12, 0.12], [top - 0.24, top - 0.2], iron);
		} else {
			block(soup, axes, [t - 0.13, t + 0.13], [-0.13, 0.13], [top - 0.26, top - 0.15], glass);
			block(soup, axes, [t - 0.15, t + 0.15], [-0.15, 0.15], [top - 0.15, top], iron);
		}
	}
}

/** The bars over the wings: a fan under a vault, a row of panes under a high ceiling. */
function fanlight({ soup, axes, way, half }: Spot): void {
	const y = wingHigh(way);
	const top = way.high + Math.max(way.far - way.low, 0);
	if (top - y < 0.3) return;
	const at = [HINGE, 0, y] as const;
	const wood = skin(way, 'passWood', [78, 56, 40], { at });
	const iron = skin(way, 'passIron', IRON, { at });
	block(soup, axes, [HINGE - 0.05, HINGE + 0.07], [-half, half], [y, y + 0.12], wood, 'lr');
	const n = way.kind === 'vault' ? 9 : 7;
	for (let i = 1; i < n; i++) {
		if (way.kind === 'vault') {
			const a = (Math.PI * i) / n;
			const [c, s] = [Math.cos(a) * half * 0.985, Math.sin(a) * way.wide * SPRING * 0.985];
			rod(soup, axes, [HINGE, c * 0.22, y + 0.12 + s * 0.12], [HINGE, c, y + s], 0.011, iron);
		} else {
			const s = -half + (way.wide * i) / n;
			rod(soup, axes, [HINGE, s, y + 0.1], [HINGE, s, top - 0.02], 0.011, iron);
		}
	}
}

/** All of it. */
export function overhead(set: Spot): void {
	beams(set);
	pipes(set);
	lamps(set);
	if (set.way.kind !== 'drive') fanlight(set);
}
