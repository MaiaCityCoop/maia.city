// The hedges and flower beds of the map (plots.ts) as shapes to draw.
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import type { HeightAt } from '../../city/height';
import { type Plot, type Pt, raised, type Tuft, tuftsOn } from './plots';

export { type Plot, planted, readPlots, type Tuft } from './plots';

/** Cuts a ring with its holes into triangles, by the numbers of their corners. */
export const cap = (rings: Pt[][]): number[] => {
	const flat = rings.map((ring) => ring.map(([x, z]) => new Vector2(x, z)));
	return ShapeUtils.triangulateShape(flat[0]!, flat.slice(1)).flat();
};

/** One mesh for all hedges or for all beds, few enough triangles to be drawn always. */
export function bodies(plots: Plot[], hedge: boolean, height: HeightAt): BufferGeometry {
	const { pos, normal, leaf, index } = raised(plots, hedge, { height, cap });
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
	geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
	geometry.setAttribute('leaf', new BufferAttribute(new Float32Array(leaf), 3));
	geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
	return geometry;
}

export function tuftsOf(plots: Plot[], height: HeightAt): Tuft[] {
	const out: Tuft[] = [];
	plots.forEach((plot, i) => tuftsOn(plot, i, height, out));
	return out;
}
