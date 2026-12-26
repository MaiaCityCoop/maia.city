import type { Kit, Shown } from '../../version';
import { buildGround } from './src/engine/ground/index';
import { share } from './src/engine/surface';

export const make = ({ data, height }: Kit): Shown => ({
	object: buildGround(data.ground!, height),
	update: share
});
