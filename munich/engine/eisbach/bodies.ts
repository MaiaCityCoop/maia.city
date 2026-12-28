// What was built and what grows at the wave, for whoever walks there: bridge and parapet, the wall
// behind the queue, kerbs and fences cut out of the one mesh they are drawn as, and the boles.
import type { BufferGeometry } from 'three';
import { BRIDGE, STRETCH, WAVE } from './plan';
import type { HeightAt } from '../../city/height';
import { type Body, post } from '../body';
import { bodiesOfMould, type Mould } from '../mould';
import { made } from '../render/queue';
import { bridge, lidOf } from './place/bridge';
import { geometryOf } from './place/made';
import { Solid } from './place/solid';
import { things } from './place/things';
import { boles } from './place/trees';
import { walls } from './place/walls';

function* shaping(land: HeightAt): Generator<void, BufferGeometry> {
	const c = new Solid();
	bridge(c, lidOf(land));
	yield;
	walls(c);
	yield;
	things(c);
	yield;
	return geometryOf(c.shape(() => 1));
}

/** `land` is the height one stands on, with the wave's own inside HOME. */
export function waveMould(land: HeightAt): Mould {
	const shape = () => made(shaping(land));
	const [x, z] = WAVE.at;
	const reach = Math.max(Math.abs(STRETCH.north - z), Math.hypot(BRIDGE.west[0] - x, 30));
	return { name: 'wall at the wave', at: [x, z], reach, shape };
}

/** The same with its bodies cut already, a few milliseconds at every step: for a picture that is
 * running, where moulding all of it when somebody comes near would be felt. */
export function* waveCut(land: HeightAt): Generator<void, Mould> {
	const { shape: _, ...mould } = waveMould(land);
	const shape = yield* shaping(land);
	yield;
	const bodies = bodiesOfMould({ ...mould, shape: () => shape }, land);
	return { ...mould, bodies: () => bodies };
}

/** The trees of the place; up to the height at which a bole parts or bends. */
export const waveBoles = (land: HeightAt): Body[] =>
	boles().map(({ x, z, bole }) => post('trunk', x, land(x, z), z, bole, 2.2));
