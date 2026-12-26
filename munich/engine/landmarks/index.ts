// The buildings everyone knows, modelled one by one.
import { Group } from 'three';
import type { Build } from '../parts';

export const buildLandmarks: Build = () => ({
	layer: 'facades',
	object: new Group(),
	update() {},
	dispose() {}
});
