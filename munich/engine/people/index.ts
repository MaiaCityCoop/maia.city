// People, and the street's furniture they use.
import { Group } from 'three';
import type { Build } from '../parts';

export const buildPeople: Build = () => ({
	layer: 'people',
	object: new Group(),
	update() {},
	dispose() {}
});
