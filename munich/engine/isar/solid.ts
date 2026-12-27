// What of the southern walk one cannot walk through, for the walker's space: the flood wall, the
// kiosk, benches, tubs, bins, lamps, signs, railings, and the bicycles people came with for as long
// as they are drawn. The sizes are those of isar/things; nothing here is a list of its own.
import { type Body, isPost } from '../body';
import { newTouch, solidsOf } from '../move/solids';
import type { Indoors } from '../move/space';
import { fullness, type Thing } from './things';
import type { Sky } from './things/air';
import { bodyOf } from './things/bodies';

/** Half the width of whoever walks. */
const GIRTH = 0.24;
const touch = newTouch();

export type Standing = Indoors & {
	/** Whoever came to the lawns has brought a bicycle; it leaves with them. */
	tide(sky: Sky): void;
};

export function solid(things: readonly Thing[]): Standing {
	const all = things.flatMap((thing): { body: Body; brought?: number }[] => {
		const body = bodyOf(thing);
		return body ? [{ body, brought: thing.brought }] : [];
	});
	// Solids counts its blocks first and then its posts.
	const own = [...all.filter((a) => !isPost(a.body)), ...all.filter((a) => isPost(a.body))];
	const bodies = own.map((a) => a.body);
	const solids = solidsOf(bodies);
	let last = -1;
	return {
		floor: () => null,
		// For whoever asks without a Space; the city's own takes the bodies and pushes softly.
		free: (x, y, z) => (solids.stands(x, z, GIRTH, y + 0.38, y + 1.75, touch) ? false : null),
		solids: () => solids,
		tide(sky) {
			// In the same steps in which the things themselves come and go (things/field.ts).
			const full = Math.round(fullness(sky) * 24) / 24;
			if (full === last) return;
			last = full;
			own.forEach(({ brought }, i) => {
				if (brought !== undefined) solids.gone[i] = brought >= full ? 1 : 0;
			});
		}
	};
}
