// Parts of the lake that nobody can make out from the far side of the city: its people and birds,
// the boats' planks, the beer garden. They are built when somebody comes within sight of them, so
// a city that is opened at Marienplatz neither waits for them nor pays for them.
import { Group, type Vector3 } from 'three';
import type { Frame, Part } from '../part';
import { settle } from '../render/once';
import { BOX, LEVEL } from './place';

/** Closer than this many metres everything is there at once, whatever the wait. */
const AT_ONCE = 420;
/** Pictures that are drawn between two such builds while somebody comes nearer. */
const PAUSE = 12;
let pause = 0;

/** Metres from an eye to the lake's box, over the water or beside it. */
export function awayFrom({ x, y, z }: Pick<Vector3, 'x' | 'y' | 'z'>): number {
	const dx = Math.max(BOX.minX - x, x - BOX.maxX, 0);
	const dz = Math.max(BOX.minZ - z, z - BOX.maxZ, 0);
	return Math.hypot(dx, Math.max(y - LEVEL, 0), dz);
}

/** What a part can be built from beforehand, each a few milliseconds of work or tens at most. */
export type Jobs = readonly (() => void)[];
/** Milliseconds of jobs in one picture. */
const WORK = 4;

/** The part `build` makes, once an eye is within `reach` metres of the lake. Its `jobs` are done
 * before that, a few in every picture, while somebody comes nearer. */
export function nearby(
	layer: Part['layer'],
	reach: number,
	build: () => Part,
	jobs?: () => Jobs
): Part {
	const object = new Group();
	let part: Part | undefined;
	let broken = false;
	let todo: (() => void)[] | undefined;
	/** One broken part must not take the city with it, nor be tried again for every picture. */
	const make = (): Part | undefined => {
		try {
			return build();
		} catch (error) {
			broken = true;
			console.error('a part of the lake is missing:', error);
		}
	};
	return {
		layer,
		object,
		update(frame: Frame) {
			if (broken) return;
			if (!part) {
				const far = awayFrom(frame.camera.position);
				if (far > reach) return;
				// A film's cut has all the time it needs; whoever walks gets one part after the other.
				if (far > AT_ONCE && frame.dt > 0) {
					if (pause-- > 0) return;
					todo ??= [...(jobs?.() ?? [])];
					if (todo.length) {
						for (const end = performance.now() + WORK; todo.length && performance.now() < end; )
							todo.shift()!();
						return;
					}
				}
				pause = PAUSE;
				part = make();
				if (!part) return;
				object.name ||= part.object.name;
				object.add(part.object);
				settle(object);
			}
			part.update(frame);
		},
		dispose() {
			part?.dispose();
		}
	};
}
