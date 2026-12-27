// Every model at every degree of detail, built once.
import type { BufferGeometry } from 'three';
import { bike } from './bikes';
import { bus } from './bus';
import { BODY, type CarKind } from './bodies';
import { car } from './cars';
import type { Shape } from './shape';
import { type Section, tramSection } from './tram';

export type Model = CarKind | 'bus' | 'bike' | 'cargo' | Section;
export const MODELS: readonly Model[] = [
	...(Object.keys(BODY) as CarKind[]),
	'bus',
	'bike',
	'cargo',
	'head',
	'middle',
	'power',
	'tail'
];

type Fine = 0 | 1 | 2 | 3 | 4;
function shape(model: Model, fine: Fine): Shape {
	if (model in BODY) return car(model as CarKind, fine);
	if (model === 'bus') return bus(fine as 0 | 1 | 2 | 3);
	const coarse = Math.min(fine, 2) as 0 | 1 | 2;
	if (model === 'bike' || model === 'cargo') return bike(model, coarse);
	return tramSection(model as Section, coarse);
}

/** How many degrees of detail each model has; the last one serves all distances beyond. */
export const DEGREES: Record<Model, 3 | 4 | 5> = {
	compact: 5,
	estate: 5,
	suv: 5,
	saloon: 5,
	van: 5,
	bus: 4,
	bike: 3,
	cargo: 3,
	head: 3,
	middle: 3,
	power: 3,
	tail: 3
};

export function buildModels(): Map<Model, BufferGeometry[]> {
	return new Map(
		MODELS.map((m) => [
			m,
			Array.from({ length: DEGREES[m] }, (_, i) =>
				shape(m, i as Fine).build(m === 'bike' || m === 'cargo' ? 70 : 38)
			)
		])
	);
}
