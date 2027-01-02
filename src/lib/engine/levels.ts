// A program may give a part several times, the finest first. They are levels of the same thing: the
// kernel draws the one whose faces are as large as the picture can show (engine/kernel/src/level.rs).
import type { Part } from './program';

/** The parts in the order they came in, each with all its levels. */
export function levelsOf(parts: readonly Part[]): Part[][] {
	const all = new Map<number, Part[]>();
	for (const part of parts) {
		const levels = all.get(part.name);
		if (!levels) all.set(part.name, [part]);
		else if (levels[0].material === part.material) levels.push(part);
		else throw new Error('All levels of a part are made of one material');
	}
	return [...all.values()];
}
