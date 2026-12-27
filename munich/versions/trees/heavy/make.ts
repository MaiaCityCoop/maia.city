import type { Kit, Shown } from '../../version';
import { buildTrees } from './src/engine/trees';

export const make = ({ data, height }: Kit): Shown => ({
	object: buildTrees(data.props!, height),
	update() {}
});
