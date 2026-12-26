// Faces for the plain bodies:  windows, plaster, shops, cornices, tiles and dormers.
import { Group } from 'three';
import type { Build } from '../parts';

export const buildFacades: Build = () => ({
	layer: 'facades',
	object: new Group(),
	update() {},
	dispose() {}
});
