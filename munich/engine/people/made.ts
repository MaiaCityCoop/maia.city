// Models by name, each made once. Those of measured people are made beside the page
// (engine/maker.ts) and lie here until somebody asks for them. What does not lie here is made on
// the spot, and comes out the same.
import type { Packed } from './library';

type Tell = (name: string, model: Packed) => void;
const waiting = new Map<string, Packed>();
const taken = new Set<string>();
let tell: Tell | undefined;

/** Lays a model down for whoever asks. If it was made here in the meantime nobody will. */
export function lay(name: string, model: Packed): void {
	if (!taken.has(name)) waiting.set(name, model);
}

/** The model of this name; whoever gets it keeps it. */
export function made(name: string, make: () => Packed): Packed {
	const model = waiting.get(name) ?? make();
	waiting.delete(name);
	taken.add(name);
	tell?.(name, model);
	return model;
}

/** Calls back with every model as soon as it is made. */
export function listen(to: Tell): void {
	tell = to;
}
