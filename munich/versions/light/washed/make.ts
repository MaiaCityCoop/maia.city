import type { Air } from '../../../engine/part';
import type { Kit, Lamp } from '../../version';
import { Light } from './src/engine/light';

/** The first light knew hours and seasons, but no weather. */
export const make = (kit: Kit): Lamp => {
	const light = new Light(kit.scene);
	return {
		get now() {
			return light.now;
		},
		get exposure() {
			return light.exposure;
		},
		set: ({ season, weather, hour }: Air) => light.set({ season, weather, hour }, hour),
		follow: (camera, look) => light.follow(camera, look)
	};
};
