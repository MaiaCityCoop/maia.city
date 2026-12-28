// The page before one can move in it: whoever opens it sees the sky at once, and the eye comes down
// from there to where it opens as soon as there is a city to see.
import type { Walls } from '../city/outlines';
import type { Stage } from '../engine/stage';
import { fovOn, place, type View } from '../engine/zoom';
import type { World } from '../film/types';
import { readAddress } from './address';
import { ALL, START } from './controls';
import { everyFrame } from './dom';
import { lifted, sinks } from './sky';
import type { Stay } from './stay';

const SKYLINE: View = { x: 0, z: 40, zoom: 0.78, yaw: -0.35, tilt: 0 };

/** Where the page opens: at the place its address names, or over the middle of the city. */
export const opensAt = (): View => readAddress(location.hash)?.view ?? { ...SKYLINE };

/** What the sky is drawn on, and whatever comes under it. */
export type Seen = Pick<
	Stage,
	'camera' | 'draw' | 'height' | 'quality' | 'set' | 'show' | 'size' | 'stand' | 'standing'
> & { walls?: Pick<Walls, 'roof' | 'blocks'> };

/** Whether there is a city to look at: before that there is only sky. */
const grounded = ({ standing }: Seen): boolean =>
	standing.parts.some(({ layer, object }) => layer === 'blocks' && object.visible);

/** Draws it in the light and from the place the link asks for, until it is stopped; then it says how
 * far up the eye still looks. `drawn` may be another one from frame to frame. */
export function growing(drawn: () => Seen, host: HTMLElement, stay: Stay): () => number {
	const view = opensAt();
	const world: World = readAddress(location.hash)?.world ?? {
		hour: 10,
		season: 'summer',
		weather: 'clear'
	};
	const governor = stay.governor();
	const size = () =>
		drawn().size(host.clientWidth, host.clientHeight, governor.ratio, governor.screen);
	const watch = new ResizeObserver(size);
	let up = 1;
	const draw = (dt: number) => {
		const city = drawn();
		city.quality = governor.quality;
		city.set(world, world.hour, dt);
		const seen = place(view, city.height, city.walls as Walls);
		seen.fov = fovOn(seen.fov, city.camera.aspect);
		if (grounded(city)) up = sinks(up, dt);
		city.stand(lifted(seen, up));
		city.draw(START, dt);
	};
	drawn().show(ALL);
	size();
	draw(0);
	watch.observe(host);
	const stop = everyFrame(stay.steady(draw), () => {});
	return () => {
		stop();
		watch.disconnect();
		return up;
	};
}
