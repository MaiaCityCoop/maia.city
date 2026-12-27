// Takes parts away from a finished model: the rider from a bicycle, the glass from a bus.
import type { BufferGeometry } from 'three';
import { STUFF } from '../../traffic/models/shape';

/** Keeps the triangles whose first corner passes. */
export function only(
	g: BufferGeometry,
	keep: (stuff: number, motion: number, z: number) => boolean
): BufferGeometry {
	const [part, position] = [g.attributes.part!, g.attributes.position!];
	const index = Array.from(g.index!.array);
	const kept: number[] = [];
	for (let i = 0; i < index.length; i += 3) {
		const a = index[i]!;
		if (keep(part.getX(a), Math.round(part.getY(a)), position.getZ(a)))
			kept.push(index[i]!, index[i + 1]!, index[i + 2]!);
	}
	g.setIndex(kept);
	return g;
}

/** A body one sits in: from within one looks out through its windows, and the sun comes in. */
export const unglazed = (g: BufferGeometry): BufferGeometry =>
	only(g, (stuff) => stuff !== STUFF.glass && stuff !== STUFF.pane);
