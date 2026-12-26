// The sky:  atmosphere, sun, moon, stars, volumetric clouds and their shadow on the city.
import { Group } from 'three';
import type { Build } from '../parts';

export const buildSky: Build = () => ({
	layer: 'weather',
	object: new Group(),
	update() {},
	dispose() {}
});
