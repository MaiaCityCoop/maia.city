// What a check found, and how much of it is still allowed. A limit is the count of the day it was
// written down: it may go down when a cause is mended, and never up.
import { expect } from 'bun:test';
import limits from './limits.json';

export type Fault = { x: number; z: number; much: number; what: string };
export type Kind = keyof typeof limits;

/** Says how many faults there are with the ten worst places, and holds them against the limit. */
export function hold(kind: Kind, faults: readonly Fault[], unit = 'm'): void {
	const worst = [...faults].sort((a, b) => b.much - a.much).slice(0, 10);
	const most = limits[kind];
	console.log(`${kind}: ${faults.length} (at most ${most})`);
	for (const { x, z, much, what } of worst)
		console.log(
			`   ${x.toFixed(0)}, ${z.toFixed(0)}: ${much.toFixed(2)} ${unit}${unit && ' '}${what}`
		);
	expect({ [kind]: faults.length > most ? `${faults.length}, more than ${most}` : 'fine' }).toEqual(
		{
			[kind]: 'fine'
		}
	);
}
