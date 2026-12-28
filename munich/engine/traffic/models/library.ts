// Every model at every degree of detail, built once.
import type { BufferGeometry } from 'three';
import { made, pause } from '../../render/queue';
import { bike } from './bikes';
import { bus } from './bus';
import { BODY, type CarKind } from './bodies';
import { car } from './cars';
import { MORE, type More } from './more';
import type { Shape } from './shape';
import { small, type Small } from './small';
import { type Section, tramSection } from './tram';

export type Model = CarKind | More | 'bus' | 'bike' | 'cargo' | 'bike left' | Small | Section;
export const MODELS: readonly Model[] = [
	...(Object.keys(BODY) as CarKind[]),
	...(Object.keys(MORE) as More[]),
	'bus',
	'bike',
	'cargo',
	'bike left',
	'kick',
	'scooter',
	'head',
	'middle',
	'power',
	'tail'
];

type Fine = 0 | 1 | 2 | 3 | 4;
function shape(model: Model, fine: Fine): Shape {
	if (model in BODY || model in MORE) return car(model as CarKind | More, fine);
	if (model === 'bus') return bus(fine as 0 | 1 | 2 | 3);
	const coarse = Math.min(fine, 2) as 0 | 1 | 2;
	if (model === 'bike' || model === 'cargo') return bike(model, coarse);
	if (model === 'bike left') return bike('bike', coarse, false);
	if (model === 'kick' || model === 'scooter') return small(model, coarse);
	return tramSection(model as Section, coarse);
}

/** How many degrees of detail each model has; the last one serves all distances beyond. */
export const DEGREES: Record<Model, 3 | 4 | 5> = {
	compact: 5,
	estate: 5,
	suv: 5,
	saloon: 5,
	van: 5,
	hatch: 5,
	touring: 5,
	cross: 5,
	limousine: 5,
	crew: 5,
	bus: 4,
	bike: 3,
	cargo: 3,
	'bike left': 3,
	kick: 3,
	scooter: 3,
	head: 3,
	middle: 3,
	power: 3,
	tail: 3
};

/** Made of tubes and people: rounded over sharper edges than sheet metal is. */
const ROUND = new Set<Model>(['bike', 'cargo', 'bike left', 'kick']);

export type Models = Map<Model, BufferGeometry[]>;
export const buildModels = (finest = 0): Models => made(modelling(finest));

/** All degrees of every model, or of a few, one after the other. Of a car those finer than `finest`
 * are that one again: a car is what weighs, and what a small machine draws a little plainer from
 * close by. */
export function* modelling(finest = 0, only = MODELS): Generator<void, Models> {
	const models: Models = new Map();
	for (const m of only) {
		const from = m in BODY || m in MORE ? finest : 0;
		const own: BufferGeometry[] = [];
		for (let fine = from; fine < DEGREES[m]; fine++) {
			const plan = yield* pause(shape(m, fine as Fine));
			own.push(yield* pause(plan.build(ROUND.has(m) ? 70 : 38)));
		}
		models.set(m, [...Array.from({ length: from }, () => own[0]!), ...own]);
	}
	return models;
}
