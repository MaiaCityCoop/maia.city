// Cars, bikes, buses and trams on the mapped streets and tracks.
import { Group } from 'three';
import type { Build } from '../parts';

export const buildTraffic: Build = () => ({
	layer: 'traffic',
	object: new Group(),
	update() {},
	dispose() {}
});
