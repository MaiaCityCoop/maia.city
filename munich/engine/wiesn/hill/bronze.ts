// The Bavaria once she is cast, as lists of numbers alone: so she comes over from the worker without
// a copy (../../places/sculptor.ts).
import { BufferAttribute, BufferGeometry } from 'three';
import type { Clay } from '../look/clay';
import type { Level } from '../look/yard';

export type Cast = {
	position: Float32Array;
	normal: Float32Array;
	uv: Float32Array;
	paint: Uint8Array;
	index: Uint16Array | Uint32Array;
};

export function castOf(clay: Clay): Cast {
	const { attributes, index } = clay.geometry();
	const list = (name: string) => attributes[name]!.array as Float32Array;
	return {
		...{ position: list('position'), normal: list('normal'), uv: list('uv') },
		...{ paint: attributes.paint!.array as Uint8Array, index: index!.array as Uint32Array }
	};
}

/** The same as something that can be put up on the field. */
export const shapeOf = ({ position, normal, uv, paint, index }: Cast): Level['shape'] => ({
	p: position,
	geometry() {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(position, 3));
		g.setAttribute('normal', new BufferAttribute(normal, 3));
		g.setAttribute('uv', new BufferAttribute(uv, 2));
		g.setAttribute('paint', new BufferAttribute(paint, 4, true));
		g.setIndex(new BufferAttribute(index, 1));
		return g;
	}
});
