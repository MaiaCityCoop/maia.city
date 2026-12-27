// What a count found, as a list worst first, and the number it is held to. The limits lie in
// limits.json beside this: today's numbers, which may only go down. The goal of every one is zero.
//
//   SOLID_LISTS=<folder> bun --no-env-file test --timeout 100000 munich/gates/solid.test.ts
//
// writes each list to <folder>/<kind>.txt; without the folder only the ten worst are said.
import { expect } from 'bun:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import limits from './limits.json';

export type Fault = { x: number; z: number; much: number; what: string };
export type Kind = keyof typeof limits;
const line = ({ x, z, much, what }: Fault) =>
	`${x.toFixed(1)}, ${z.toFixed(1)}: ${much.toFixed(2)} ${what}`;

export const sorted = (faults: readonly Fault[]): Fault[] =>
	[...faults].sort((a, b) => b.much - a.much);

type Held = readonly [kind: Kind, faults: readonly Fault[], counted: string];

/** Writes a list down and says its head; tells what is wrong with its number, or 'fine'. */
function told([kind, faults, counted]: Held): string {
	const [worst, most] = [sorted(faults), limits[kind]];
	const head = `${kind}: ${faults.length} (at most ${most} today, the goal is zero). ${counted}`;
	console.log([head, ...worst.slice(0, 10).map((f) => `   ${line(f)}`)].join('\n'));
	const folder = process.env.SOLID_LISTS;
	if (folder) {
		mkdirSync(folder, { recursive: true });
		const text = [head, 'x, z: how much, what', ...worst.map(line)].join('\n');
		writeFileSync(`${folder}/${kind.replaceAll(' ', '-')}.txt`, `${text}\n`);
	}
	return faults.length > most ? `${faults.length}, more than ${most}` : 'fine';
}

/** Holds kinds of faults to today's counts; every list is written before one of them fails. */
export function hold(...all: readonly Held[]): void {
	const found = all.map((held) => [held[0], told(held)]);
	expect(Object.fromEntries(found)).toEqual(
		Object.fromEntries(all.map(([kind]) => [kind, 'fine']))
	);
}
