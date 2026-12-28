// The landmarks as whoever walks meets them: each is cut out of the shape it is drawn with, so a
// fountain, a column or a porch that stands before the map's outline stops people too.
import type { BufferGeometry } from 'three';
import type { HeightAt } from '../../city/height';
import type { Mould } from '../mould';
import { Clay } from './kit/clay';
import type { Model } from './models/model';
import { wayIn } from './open';

export function shapeOf(model: Model, detail: 0 | 1, ground: HeightAt): BufferGeometry {
	const clay = new Clay(detail);
	model.make(clay, ground);
	return clay.geometry();
}

/** The same in pieces: moulded part by part, and then written down corner by corner. */
export function* shaping(
	model: Model,
	detail: 0 | 1,
	ground: HeightAt
): Generator<void, BufferGeometry> {
	const clay = new Clay(detail);
	for (const mould of model.parts ?? [model.make]) {
		mould(clay, ground);
		yield;
	}
	return clay.geometry();
}

/** `drawn` hands over what is moulded already; what is not, or has let go of its corners once they
 * were on the graphics card (render/once.ts), is moulded for its bodies alone. */
export const mouldsOf = (
	models: readonly Model[],
	ground: HeightAt,
	drawn: (model: Model) => BufferGeometry | undefined = () => undefined
): Mould[] =>
	models.map((model) => ({
		...{ name: model.name, at: model.at, reach: model.reach, skip: wayIn },
		shape: () => {
			const own = drawn(model);
			return own?.attributes.position?.array.length ? own : shapeOf(model, 1, ground);
		}
	}));
