// Which plain bodies a landmark model stands in for, by the building's number in the baked file.
import type { Outline } from '../../city/outlines';

export function replaced(_list: readonly Outline[]): Set<number> {
	return new Set();
}
