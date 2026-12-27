// A cat on the roof of a shed: it sits at the edge and looks down into the yard.
import { shedsOf } from '../../facades/roofscape';
import type { Baked, Kit } from '../../parts';
import { type Thing, thing } from '../../people/catalog';
import { chanceAt } from '../../people/random';

/** One shed in twelve has one; the sheet on a dressed shed lies this high over its boards. */
const [SHARE, SHEET] = [0.08, 0.085] as const;
/** Grey, black, ginger, tabby brown. */
const FURS = [0x77736c, 0x1f1d1c, 0xa8683a, 0x6b5a47] as const;

export function catsOn(baked: Baked, height: Kit['height']): Thing[] {
	const sheds = baked.buildings.arrays.sheds as ArrayLike<number> | undefined;
	return (sheds ? shedsOf(sheds) : []).flatMap(({ at: [x, y, z], along, half, high }) => {
		if (chanceAt(x, z, 71) > SHARE) return [];
		// Near the front, which is the side farther from the wall, somewhere along it.
		const [u, v] = [(chanceAt(x, z, 72) - 0.5) * half[0] * 1.4, half[1] - 0.12];
		const place = [x + along[0] * u - along[2] * v, z + along[2] * u + along[0] * v] as const;
		const looks = Math.atan2(-along[2], -along[0]) + (chanceAt(x, z, 73) - 0.5) * 1.2;
		const top = y + high + SHEET - height(...place);
		const tint = FURS[Math.floor(chanceAt(x, z, 74) * FURS.length)]!;
		return [thing('cat', ...place, { y: top, heading: looks, tint, summer: true })];
	});
}
