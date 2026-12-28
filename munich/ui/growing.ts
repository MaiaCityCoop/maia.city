// The city while it is being built. Nobody can walk in it yet, but whoever opens the page sees the
// sky at once, then the ground and the skyline, and every other part as soon as it is ready.
import type { City } from '../engine/city';
import type { Part } from '../engine/part';
import { fovOn, place, raised, type View } from '../engine/zoom';
import type { World } from '../film/types';
import { readAddress } from './address';
import { everyFrame } from './dom';
import { ALL } from './explore';
import type { Stay } from './stay';

/** The free city's clock starts here too, so that the clouds do not jump when it takes over. */
const START = 1200;
const SKYLINE: View = { x: 0, z: 40, zoom: 0.78, yaw: -0.35, tilt: 0 };

/** Seconds in which the eye comes down from the sky once there is a city to see. */
const COMES = 0.7;

/** Whether the plain houses stand and are seen: before them there is only sky. */
const grounded = (city: City): boolean =>
	(city as unknown as { parts: Part[] }).parts.some(
		({ layer, object }) => layer === 'blocks' && object.visible
	);

/** Where the page opens: at the place its address names, or over the middle of the city. */
export const opensAt = (): View => readAddress(location.hash)?.view ?? { ...SKYLINE };

/** Draws it in the light and from the place the link asks for, until it is stopped. */
export function growing(city: City, host: HTMLElement, stay: Stay): () => void {
	const view = opensAt();
	const world: World = readAddress(location.hash)?.world ?? {
		hour: 10,
		season: 'summer',
		weather: 'clear'
	};
	const governor = stay.governor();
	const size = () =>
		city.size(host.clientWidth, host.clientHeight, governor.ratio, governor.screen);
	const watch = new ResizeObserver(size);
	/** 1 while there is nothing but sky, 0 when one looks at the city. */
	let up = 1;
	const draw = (dt: number) => {
		city.quality = governor.quality;
		city.set(world, world.hour, dt);
		const seen = place(view, city.height, city.walls);
		seen.fov = fovOn(seen.fov, city.camera.aspect);
		if (grounded(city)) up *= Math.exp(-dt / COMES);
		const { eye, look } = seen;
		const flat = Math.hypot(look[0] - eye[0], look[2] - eye[2]);
		const pitch = Math.atan2(look[1] - eye[1], flat);
		if (up > 1e-3) look[1] = eye[1] + Math.tan(pitch + raised(pitch, seen.fov) * up) * flat;
		city.stand(seen);
		city.draw(START, dt);
	};
	city.show(ALL);
	size();
	draw(0);
	watch.observe(host);
	const stop = everyFrame(stay.steady(draw), () => {});
	return () => {
		stop();
		watch.disconnect();
	};
}
