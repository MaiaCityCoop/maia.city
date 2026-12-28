// Which trees of the lake are weeping willows (plants/willow.ts), and how thick any of them is.
import { chance } from '../../plants/species';
import { foot, TALL } from '../../plants/willow';
import { type LakeTree, toBank } from '../place';

/** Not in the map: in photographs every fourth tree or so at the water is a weeping willow. */
export const weeps = ({ x, z, kind, tall }: LakeTree): boolean => {
	const off = kind === 'bush' || tall < 9 ? 99 : toBank(x, z);
	return off < 7 && chance(x * 1.7, z * 1.3) < 0.3;
};

/** Half as thick as a tree of the lake is at the knee of whoever walks against it. */
export const boleOf = (tree: LakeTree): number =>
	weeps(tree) ? (foot(0.6) * Math.min(tree.tall, TALL)) / TALL : 0.06 + tree.tall * 0.012;
