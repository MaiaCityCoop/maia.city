// Houses of the map whose place this walk's own take: the kiosk at the bridge.
import type { Pt } from '../../city/geo';
import type { Outline } from '../../city/outlines';
import { middleOf, sizeOf } from '../landmarks/replaced';
import type { Floor } from './floor';
import type { Thing } from './things';

/** The middle of its body, by the map, and the way its long front looks: to the street corner. */
export const KIOSK: { at: Pt; looks: Pt } = { at: [43.9, 1090.6], looks: [-0.654, -0.757] };

export const kioskOf = (list: readonly Outline[]): number[] =>
	list
		.filter(({ ring }) => {
			const [x, z] = middleOf(ring);
			return Math.hypot(x - KIOSK.at[0], z - KIOSK.at[1]) < 5 && sizeOf(ring) < 160;
		})
		.map(({ i }) => i);

export function kioskThing(floor: Floor): Thing {
	const [x, z] = KIOSK.at;
	const [lx, lz] = KIOSK.looks;
	const y = Math.max(...[-6, 0, 6].map((d) => floor.at(x + lx * 4 - lz * d, z + lz * 4 + lx * d)));
	return { kind: 'kiosk', x, z, y, turn: Math.atan2(lx, lz) };
}
