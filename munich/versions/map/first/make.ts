import type { Kit, Shown } from '../../version';
import { buildGround } from './src/engine/ground';

export const make = ({ data, height }: Kit): Shown => ({
	object: buildGround(data.ground!, height),
	update() {}
});
