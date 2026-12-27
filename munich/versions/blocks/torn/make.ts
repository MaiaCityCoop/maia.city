import type { Kit, Shown } from '../../version';
import { buildBlocks } from './src/engine/blocks';

export const make = ({ data }: Kit): Shown => ({
	object: buildBlocks(data.buildings!),
	update() {}
});
