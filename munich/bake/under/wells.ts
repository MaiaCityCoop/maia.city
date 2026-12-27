// The shafts the stairs climb through: how much of the ceiling below and of the floor or the
// pavement above has to be open, so that nobody hits his head.
import type { Pt } from '../../city/geo';
import { within } from '../../city/outlines';
import type { Entrance, Flight, Floor, Well } from '../../engine/under/plan';

/** Metres of free height over the steps, and the thickness of the pavement or a floor. */
export const CLEAR = 2.35;
const THICK = 0.45;
/** From the outer flight to the shaft's wall. */
const MARGIN = 0.32;

type Axis = { up: Pt; right: Pt; run: number; slope: number };
export function axisOf({ low, high }: Pick<Well, 'low' | 'high'>): Axis {
	const [dx, dz] = [high[0] - low[0], high[2] - low[2]];
	const run = Math.hypot(dx, dz);
	const up: Pt = [dx / run, dz / run];
	return { up, right: [-up[1], up[0]], run, slope: (high[1] - low[1]) / run };
}

/** `name` says what the floor of a map's level is called. */
export function wellsOf(flights: Flight[], name: (level: number) => string): Well[] {
	const count = Math.max(-1, ...flights.map((f) => f.group)) + 1;
	return Array.from({ length: count }, (_, group): Well => {
		const own = flights.flatMap((f, i) => (f.group === group ? [i] : []));
		const first = flights[own[0]!]!;
		const { right, run, slope } = axisOf(first);
		const side = (p: readonly number[]) => p[0]! * right[0] + p[2]! * right[1];
		const all = own.map((i) => flights[i]!);
		const least = Math.min(...all.map((f) => side(f.low) - f.wide / 2)) - MARGIN;
		const most = Math.max(...all.map((f) => side(f.low) + f.wide / 2)) + MARGIN;
		const shift = (least + most) / 2 - side(first.low);
		const move = ([x, y, z]: Flight['low']): Flight['low'] => [
			x + right[0] * shift,
			y,
			z + right[1] * shift
		];

		return {
			from: name(first.from),
			to: name(first.to),
			low: move(first.low),
			high: move(first.high),
			wide: most - least,
			flights: own,
			opens: 0,
			closes: 0,
			hole: Math.max(0, run - (CLEAR + THICK) / slope)
		};
	});
}

/** The opening a well needs, seen from above: in the ceiling `tall` over its foot, or at its top. */
export function wellRing(w: Well, where: 'ceiling' | 'floor', tall = 0): Pt[] {
	const { up, right, run, slope } = axisOf(w);
	const from = where === 'floor' ? w.hole : Math.max((tall - CLEAR) / slope, 0);
	const to = where === 'floor' ? run : Math.min((tall + 0.02) / slope, run);
	const at = (along: number, aside: number): Pt => [
		w.low[0] + up[0] * along + right[0] * aside,
		w.low[2] + up[1] * along + right[1] * aside
	];
	const half = w.wide / 2;
	return [at(to, -half), at(to, half), at(from, half), at(from, -half)];
}

/** The wells of a finished station with the names of its floors, and its ways in from the street. */
export function dig(
	folder: string,
	flights: Flight[],
	floors: Floor[],
	indoors: (p: Pt) => boolean
): { wells: Well[]; entrances: Entrance[] } {
	const near = (y: number) => floors.toSorted((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0]!;
	const wells = wellsOf(flights, () => folder).map((w): Well => {
		const { slope, run } = axisOf(w);
		const lower = near(w.low[1]);
		const { to } = flights[w.flights[0]!]!;
		const tall = Math.max(
			...lower.cells.filter((c) => c.kind === kindAt(lower, w)).map((c) => c.high)
		);
		return {
			...w,
			from: lower.name,
			to: to === 0 ? 'street' : near(w.high[1]).name,
			opens: Math.max((tall - CLEAR) / slope, 0),
			closes: Math.min(tall / slope, run)
		};
	});
	const entrances = wells.flatMap((w, well): Entrance[] => {
		if (w.to !== 'street') return [];
		const { up } = axisOf(w);
		const ring = wellRing(w, 'floor');
		const middle: Pt = [(ring[0]![0] + ring[2]![0]) / 2, (ring[0]![1] + ring[2]![1]) / 2];
		return [
			{
				ring,
				y: w.high[1],
				top: [w.high[0], w.high[2]],
				down: [-up[0], -up[1]],
				well,
				indoors: indoors(middle)
			}
		];
	});
	return { wells, entrances };
}

const kindAt = (floor: Floor, { low }: Well) => {
	const hit = floor.cells.find((c) => within(c.area.ring, low[0], low[2]));
	return (hit ?? floor.cells[0]!).kind;
};
