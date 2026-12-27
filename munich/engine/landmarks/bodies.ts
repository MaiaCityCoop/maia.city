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

/** `drawn` hands over what is moulded already; what is not is moulded for its bodies alone. */
export const mouldsOf = (
	models: readonly Model[],
	ground: HeightAt,
	drawn: (model: Model) => BufferGeometry | undefined = () => undefined
): Mould[] =>
	models.map((model) => ({
		...{ name: model.name, at: model.at, reach: model.reach, skip: wayIn },
		shape: () => drawn(model) ?? shapeOf(model, 1, ground)
	}));
