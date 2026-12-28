// The shelf (render/shelf.ts) knows a model by its numbers: one that is moulded anew would lie there
// a second time, and a third time after the next visit. So whoever may be built again asks here for
// what they put on it.
import { type Packed, pack } from './library';
import type { Shape } from './models/shape';

const kept = new Map<string, Packed>();

/** A model that is packed when it is first asked for and is the same one ever after. */
export function once(name: string, make: () => Packed): Packed {
	const known = kept.get(name) ?? make();
	kept.set(name, known);
	return known;
}

/** The same for one that is still to be packed. */
export const shelved = (name: string, make: () => Shape): Packed => once(name, () => pack(make()));
