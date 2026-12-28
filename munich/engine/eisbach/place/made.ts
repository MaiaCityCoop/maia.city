// What the page makes of a shape grown elsewhere.
import { BufferAttribute, BufferGeometry } from 'three';
import type { Shape } from './shape';

export function geometryOf({ lists, index, thick }: Shape): BufferGeometry {
	const g = new BufferGeometry();
	for (const [name, { array, each, unit }] of Object.entries(lists))
		g.setAttribute(name, new BufferAttribute(array, each, unit));
	g.setIndex(new BufferAttribute(index, 1));
	if (thick !== undefined) g.userData.thick = thick;
	if (!lists.normal) g.computeVertexNormals();
	return g;
}
