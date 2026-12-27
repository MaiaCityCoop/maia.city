// The named buildings of the centre, for whoever looks for one by its name.
import { CORE, inBox } from '../city/geo';
import { boundsOf, toPath } from './clip';
import { polygonsOf, rows } from './source';

/** Every named building of the centre at the middle of its outline, split into parts or not. */
export function places(): { name: string; x: number; z: number }[] {
	return rows('building').flatMap((row) => {
		const name = row.names?.primary;
		const outer = polygonsOf(row.geometry)[0]?.[0];
		if (!name || !outer) return [];
		const b = boundsOf([toPath(outer)]);
		const [x, z] = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
		return inBox(x, z, CORE)
			? [{ name, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }]
			: [];
	});
}
