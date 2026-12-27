// What a walker cannot walk through in a gateway: the guard stones at its corners and the bicycles
// that lean on its right wall. They stand where furniture.ts draws them.
import type { House } from '../../facades/houses';
import { onWay, type WayIn } from '../plan';
import { Axes } from './frame';
import { bikesIn, guarded } from './furniture';

/** Half the breadth of a body, the radius of a stone at the knee, and how far a bicycle stands out. */
const [BODY, STONE, BIKE] = [0.25, 0.2, 0.55] as const;

type Find = (i: number) => House | undefined;
type Solid = { axes: Axes; stones: readonly (0 | 1)[]; bikes: readonly number[] };
const known = new Map<WayIn, Solid>();
function solidOf(way: WayIn, houses: Find): Solid {
	let own = known.get(way);
	if (!own) {
		const axes = new Axes(way, houses);
		known.set(way, (own = { axes, stones: guarded(way), bikes: bikesIn(axes) }));
	}
	return own;
}

/** Whether a body in or before this way would stand in something. */
export function standsIn(way: WayIn, x: number, z: number, houses: Find): boolean {
	const [t, s] = onWay(way, x, z);
	const half = way.wide / 2;
	if (t < -1 || t > way.length + 1 || Math.abs(s) > half + 1) return false;
	const { axes, stones, bikes } = solidOf(way, houses);
	for (const end of stones) {
		const foot = axes.end(end, Math.sign(s) * half) + (end ? 0.05 : -0.05);
		if (Math.hypot(t - foot, Math.abs(s) - half - 0.02) < STONE + BODY) return true;
	}
	for (let i = 0; i < bikes.length; i++) {
		const [from, to] = [bikes[i]! - 0.3 - BODY, bikes[i]! + 1.35 + BODY];
		if (t > from && t < to && s > half - BIKE - i * 0.1 - BODY) return true;
	}
	return false;
}
