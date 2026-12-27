// What was built and what grows at the wave, for whoever walks there: bridge and parapet, the wall
// behind the queue, kerbs and fences cut out of the one mesh they are drawn as, and the boles.
import { BRIDGE, STRETCH, WAVE } from './plan';
import type { HeightAt } from '../../city/height';
import { type Body, post } from '../body';
import type { Mould } from '../mould';
import { bridge } from './place/bridge';
import { Solid } from './place/solid';
import { things } from './place/things';
import { boles } from './place/trees';
import { walls } from './place/walls';

/** `land` is the height one stands on, with the wave's own inside HOME. */
export function waveMould(land: HeightAt): Mould {
	const shape = () => {
		const c = new Solid();
		bridge(c, land);
		walls(c);
		things(c);
		return c.geometry(() => 1);
	};
	const [x, z] = WAVE.at;
	const reach = Math.max(Math.abs(STRETCH.north - z), Math.hypot(BRIDGE.west[0] - x, 30));
	return { name: 'wall at the wave', at: [x, z], reach, shape };
}

/** The trees of the place; up to the height at which a bole parts or bends. */
export const waveBoles = (land: HeightAt): Body[] =>
	boles().map(({ x, z, bole }) => post('trunk', x, land(x, z), z, bole, 2.2));
