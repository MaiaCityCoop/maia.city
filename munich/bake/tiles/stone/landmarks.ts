// The famous buildings, as the whole city moulds them (engine/landmarks/index.ts): on the land
// everybody stands on, each with the bodies that are cut out of its own shape.
import { mouldsOf, shapeOf } from '../../../engine/landmarks/bodies';
import { MODELS } from '../../../engine/landmarks/models';
import { type Whole, wholeCity } from '../ground/city';
import type { Block } from '.';
import { cutOf } from './riverside';

export const landmarks = (whole: Whole = wholeCity()): Block[] =>
	MODELS.map((model): Block => {
		const { name, at, reach, near } = model;
		return {
			...{ name, at: [at[0], at[1]], reach, near },
			shape: (detail) => shapeOf(model, detail, whole.height),
			bodies: () => cutOf(mouldsOf([model], whole.height), whole)
		};
	});
