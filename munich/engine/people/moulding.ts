// The models people are put together from, made one after the other. Each is made once and kept
// (pieces.ts), and all together are a second or two of work: whoever opens the first wardrobe would
// have the picture stand still for as long.
import { MODELS } from './pieces';

/** Makes whatever nobody has asked for yet. */
export function* moulding(): Generator<void, void> {
	for (const { make, small, closest } of MODELS) {
		for (const fine of [true, false, ...(closest ? (['closest'] as const) : [])]) {
			make(fine);
			yield;
		}
		small?.();
		yield;
	}
}
