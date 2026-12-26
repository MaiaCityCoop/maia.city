import type { Kit, Shown } from '../../version';
import { buildTrees } from './src/engine/plants/index';
import { share } from './src/engine/surface';

export const make = ({ data, height }: Kit): Shown => ({
	object: buildTrees(data.props!, height),
	update: share
});
