import type { Kit, Shown } from '../../version';
import { buildBlocks } from './src/engine/facades/blocks';
import { share } from './src/engine/surface';

export const make = ({ data }: Kit): Shown => ({
	object: buildBlocks(data.buildings!, () => false),
	update: share
});
