// Where a Space (engine/move/space.ts) finds everything solid without naming the register, which
// knows the plan of every part of the city: half a megabyte of script, and whoever walks through the
// first picture (engine/stream/early) meets nothing but houses. The register says here what it has.
import type { Body } from '../body';
import type { Ground } from '../part';

let all: ((ground: Ground) => Body[]) | undefined;

export const knows = (bodies: (ground: Ground) => Body[]): void => {
	all = bodies;
};
/** All bodies of the city; whoever asks has to have the register among their imports. */
export function allOf(ground: Ground): Body[] {
	if (!all) throw new Error('nobody knows what is solid here: import engine/solid/register.ts');
	return all(ground);
}
