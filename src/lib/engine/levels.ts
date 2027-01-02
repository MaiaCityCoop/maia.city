// A program may give a part several times, the finest first. They are levels of the same thing: the
// kernel draws the one whose faces are as large as the picture can show (engine/kernel/src/level.rs).
import type { Part } from './program';
import { deviceOf } from './trace';

/** What one level may weigh on a phone, in bytes: a tree with every leaf of it weighs more. */
const MOST = 2_000_000;
const weight = ({ corners, faces }: Part) => corners.byteLength + faces.byteLength;

/** Whether this is a phone. Its memory does not hold a whole garden leaf by leaf. */
export const onPhone = () => ['iphone', 'android'].includes(deviceOf(navigator).kind);

/** The parts in the order they came in, each with all its levels; for a phone without the fine ones
 * that weigh too much, as long as there is a simpler one. */
export function levelsOf(parts: readonly Part[], phone = false): Part[][] {
	const all = new Map<number, Part[]>();
	for (const part of parts) {
		const levels = all.get(part.name);
		if (!levels) all.set(part.name, [part]);
		else if (levels[0].material === part.material) levels.push(part);
		else throw new Error('All levels of a part are made of one material');
	}
	const light = (levels: Part[]) =>
		levels.filter((level, i) => i === levels.length - 1 || weight(level) <= MOST);
	return phone ? [...all.values()].map(light) : [...all.values()];
}
