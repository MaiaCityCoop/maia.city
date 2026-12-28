// The southern walk of a city that comes as one goes (engine/stream): its worn paths, what grows
// there, what stands and lies there, and its people with the ducks. Each comes and goes by itself,
// and what all of them ask for is worked out once (laid.ts). The river has to be known before.
import { Group } from 'three';
import type { Box } from '../../city/geo';
import type { Offers } from '../move/offers';
import type { Part } from '../part';
import type { Kit } from '../parts';
import { type Parcel, seen } from '../parcel';
import { COURSE, placeAt, LONG } from './course';
import { bathers, ducks, grown, lying, type Piece, worn } from '.';
import { borrowed, type Laid, returned } from './laid';
import { shoreNow } from './shore';

const MB = 1e6;
/** Metres from spot to spot down the river, and across it: whoever is near one is near the walk. */
const APART = 80;
const ACROSS = [-90, 0, 90] as const;

const SPOTS = Array.from({ length: Math.ceil(LONG / APART) }, (_, i) =>
	ACROSS.map((v) => placeAt(i * APART, v))
).flat();
const [XS, ZS] = [COURSE.map(({ x }) => x), COURSE.map(({ z }) => z)];
const BOX: Box = {
	...{ minX: Math.min(...XS) - 100, maxX: Math.max(...XS) + 100 },
	...{ minZ: Math.min(...ZS) - 100, maxZ: Math.max(...ZS) + 100 }
};

type Make = (laid: Laid, kit: Kit) => Generator<void, Piece[]>;

/** One piece of the walk or a few as a part of the city, with what they are all laid by. */
const part = (name: string, layer: Part['layer'], make: Make) =>
	function* (kit: Kit): Generator<void, Part & Offers> {
		const laid = yield* borrowed(kit, shoreNow()!);
		const all = yield* make(laid, kit);
		const object = new Group();
		object.name = name;
		object.add(...all.map((piece) => piece.object));
		const stands = all.find((piece) => piece.indoors)?.indoors;
		return {
			...{ layer, object },
			...(stands && {
				indoors: { floor: () => null, free: () => null, solids: () => stands.solids?.() ?? null }
			}),
			update: (frame) => {
				stands?.tide(frame.air);
				for (const piece of all) piece.update?.(frame);
			},
			dispose: () => {
				for (const piece of all) piece.dispose();
				returned();
			}
		};
	};

/** Nobody can build anything there before the river has told its shores. */
const once =
	(reach: Parcel['reach']): Parcel['reach'] =>
	(eye) =>
		shoreNow() ? reach(eye) : 0;

const piece = (
	name: string,
	layer: Part['layer'],
	{ far, card, page }: { far: number; card: number; page: number },
	make: Make
): Parcel => ({
	...{ name, layer, box: BOX, spots: SPOTS, build: part(name, layer, make) },
	...{ weight: { card: card * MB, page: page * MB }, reach: once(seen(far, far)) }
});

export const southSites = (): Parcel[] => [
	{
		...piece(
			'things on the Isar walk, south',
			'map',
			{ far: 420, card: 4, page: 3 },
			function* (laid) {
				return [yield* lying(laid)];
			}
		),
		gives: 'Isar walk, south'
	},
	piece('paths of the Isar walk, south', 'map', { far: 320, card: 3, page: 3 }, function* (laid) {
		return [yield* worn(laid)];
	}),
	piece(
		'undergrowth of the Isar walk, south',
		'map',
		{ far: 200, card: 4, page: 4 },
		function* (laid) {
			return [yield* grown(laid)];
		}
	),
	piece(
		'people on the Isar walk, south',
		'people',
		{ far: 360, card: 8, page: 4 },
		function* (laid, { renderer }) {
			const birds = yield* ducks(laid);
			yield;
			return [birds, yield* bathers(laid, renderer)];
		}
	)
];
