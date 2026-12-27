// The map marks the trees by the southern Isar as wood and lays bare leaf litter there, cut out with
// a ruler. Under those willows, poplars and maples the grass runs on up to the trunks.
import type { Arrays } from '../../../city/pack';
import { kindOf } from '../../ground/kinds';
import { onCourse } from '../course';
import { finer } from './finer';

const WORDS = 9;
/** Metres from the river's middle up to which its woods are meant; north of `FROM` begins another
 * walk. */
const [ASIDE, FROM] = [170, 650];

/** The ground's pieces with grass where the map has wood beside the southern river. */
function grassUnder(ground: Arrays): Arrays {
	const pieces = ground.pieces as Int32Array;
	const kinds = (ground.kinds as Uint8Array).slice();
	const [wood, grass] = [kindOf('wood'), kindOf('grass')];
	for (let p = 0; p < pieces.length; p += WORDS) {
		if (kinds[p / WORDS] !== wood) continue;
		const [x0, z0, size] = [pieces[p + 2]!, pieces[p + 3]!, pieces[p + 4]!];
		if (z0 < FROM - size / 2 || x0 > 960) continue;
		const c = onCourse(x0 + size / 2, z0 + size / 2);
		if (c && Math.abs(c[1]) < ASIDE) kinds[p / WORDS] = grass;
	}
	return { ...ground, kinds };
}

/** The map's ground as the southern walk lies on it; whoever reads the map asks this first. */
export const southGround = <G extends { arrays: Arrays }>(ground: G): G => ({
	...ground,
	arrays: finer(grassUnder(ground.arrays))
});
