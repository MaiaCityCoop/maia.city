// What the map has standing in the streets, all over the city. A phone's page cuts the plants and
// lamps far from where it opened out of the map (openNorth in opening.ts), for they were never drawn
// there. But signals, trees and racks far away decide where cars stop and where people have room to
// walk: whoever plans for the whole city asks here, and gets what a computer has.
import type { Arrays } from '../city/pack';
import type { Baked } from './parts';

const whole = new WeakMap<Baked, Arrays>();

/** To be called before anything is cut out: keeps what the plans ask for. */
export function keepWhole(baked: Baked): void {
	const { at, trees, plots, plotAt } = baked.props.arrays;
	whole.set(baked, { at, trees, plots, plotAt } as Arrays);
}

/** The map as it was before; the very same where nothing was cut. */
export function wholeMap<B extends Baked | undefined>(baked: B): B {
	const arrays = baked && whole.get(baked);
	return arrays ? { ...baked, props: { ...baked.props, arrays } } : baked;
}
