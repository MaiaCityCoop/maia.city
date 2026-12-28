// The lines of a traffic plan once everything that is laid along them stands. Every point of a line
// is a pair of numbers, which is an object, and a quarter of a million of them lay in the page for
// nobody: cars and trams drive by `paths`. So a line lies as plain numbers from then on, to the last
// bit the same, and whoever still asks for it gets its pairs made anew.
import type { Pt } from '../../../city/geo';
import { made } from '../../render/queue';
import type { Net } from './lanes';
import type { Plan } from './plan';

type Lined = { line: Pt[] };
const kept = new WeakMap<object, Float64Array>();

const pairs = (flat: Float64Array): Pt[] =>
	Array.from({ length: flat.length / 2 }, (_, k): Pt => [flat[k * 2]!, flat[k * 2 + 1]!]);

/** One for all of them, so that they stay alike for whoever runs through them. */
const asked: PropertyDescriptor = {
	get(this: object) {
		return pairs(kept.get(this)!);
	},
	enumerable: true,
	configurable: true
};

export const rest = (lined: readonly Lined[]): void => made(resting(lined));

/** The same, while the picture goes on. */
function* resting(lined: readonly Lined[]): Generator<void, void> {
	for (const [i, it] of lined.entries()) {
		if (i % 512 === 511) yield;
		if (kept.has(it)) continue;
		kept.set(it, Float64Array.from(it.line.flat()));
		Object.defineProperty(it, 'line', asked);
	}
}

const all = ({ lanes, links, graph }: Net): Lined[] => [...lanes, ...links, ...graph.edges];

/** To be called when streets, wires and parked cars stand. */
export const restPlan = ({ net, quiet, routes }: Pick<Plan, 'net' | 'quiet' | 'routes'>) =>
	resting([...all(net), ...all(quiet), ...routes]);

/** How many points a line has, and one of them, without making the others. */
export const pointsOf = (it: Lined): number => (kept.get(it)?.length ?? it.line.length * 2) / 2;
export function pointOf(it: Lined, k: number, out: { x: number; z: number }): void {
	const flat = kept.get(it);
	if (flat) [out.x, out.z] = [flat[k * 2]!, flat[k * 2 + 1]!];
	else [out.x, out.z] = it.line[k]!;
}
