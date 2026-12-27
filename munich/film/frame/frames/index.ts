// Every frame there is. An episode names the one it was written for, so a better frame never changes
// an old film.
import type { Frame } from '../types';
import { scenes1 } from './scenes-1';

export const FRAMES: readonly Frame[] = [scenes1];
export const nameOf = (frame: Frame) => `${frame.name}@${frame.version}`;

export function frameOf(name: string): Frame {
	const found = FRAMES.find((f) => nameOf(f) === name);
	if (!found) throw new Error(`no frame named ${name}; there are ${FRAMES.map(nameOf).join(', ')}`);
	return found;
}

/** A short key of everything a frame says: frames/lock.json holds the one it was published with. */
export function keyOf(frame: Frame): string {
	let [a, b] = [0x811c9dc5, 0x1000193];
	for (const c of JSON.stringify(frame)) {
		a = Math.imul(a ^ c.codePointAt(0)!, 0x01000193) >>> 0;
		b = Math.imul(b + c.codePointAt(0)!, 0x85ebca6b) >>> 0;
	}
	return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
