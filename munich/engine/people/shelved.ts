// The shelf (render/shelf.ts) knows a model by its numbers: one that is moulded anew would lie there
// a second time, and a third time after the next visit. So whoever may be built again asks here for
// what they put on it.
import { type Packed, pack } from './library';
import type { Shape } from './models/shape';

const kept = new Map<string, Packed>();

/** A model that is moulded when it is first asked for and is the same one ever after. */
export function shelved(name: string, make: () => Shape): Packed {
	const known = kept.get(name) ?? pack(make());
	kept.set(name, known);
	return known;
}
