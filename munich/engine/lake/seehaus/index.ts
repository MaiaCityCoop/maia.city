// The Seehaus and its beer garden on the east shore of the Kleinhesseloher See, as one part.
import { Group, type Object3D } from 'three';
import type { Frame, Part } from '../../part';
import { made, pause } from '../../render/queue';
import { nearby } from '../nearby';
import type { LakeKit } from '../parts';
import { Barn } from './barn';
import { Belongings } from './belongings';
import { Cover } from './cover';
import { Crowd } from './crowd';
import { Furniture } from './furniture';
import { Floor } from './ground';
import { House } from './house';
import { Lights } from './lights';
import { crowdNow } from './plan';
import { Served } from './served';
import { Yard } from './yard';

type Kit = Pick<LakeKit, 'renderer' | 'pass'>;
/** What the garden is put together from; `share` is how full it is, 0 to 1. */
type Thing = { object: Object3D; update(frame: Frame, share: number): void; dispose(): void };

/** Guests and what they hold belong together: the mugs follow the hands. */
function* guests(kit: Kit): Generator<void, Thing> {
	const crowd = yield* pause(yield* Crowd.gathered(kit));
	const served = new Served(crowd);
	const object = new Group();
	object.add(crowd.object, served.object);
	return {
		object,
		update(frame, share) {
			crowd.update(frame, share);
			served.update(frame, share);
		},
		dispose() {
			crowd.dispose();
			served.dispose();
		}
	};
}

type Named = {
	name: string;
	build: (kit: Kit) => Thing;
	/** What takes long is also there in pieces, for a garden somebody walks up to. */
	grow?: (kit: Kit) => Generator<void, Thing>;
};
/** Of a thing that is made in pieces the one that is made at once. */
const whole = (name: string, grow: (kit: Kit) => Generator<void, Thing>): Named => ({
	...{ name, grow },
	build: (kit) => made(grow(kit))
});
export const SEEHAUS_PARTS: Named[] = [
	whole('floor', () => Floor.laid()),
	{ name: 'furniture', build: () => new Furniture() },
	whole('guests', guests),
	{ name: 'house', build: () => new House() },
	{ name: 'cover', build: () => new Cover() },
	{ name: 'lights', build: (kit) => new Lights(kit) },
	whole('yard', () => Yard.grown()),
	{ name: 'barn', build: () => new Barn() },
	{ name: 'belongings', build: () => new Belongings() }
];

/** `without` leaves out parts by name, for whoever wants to look at one thing alone. */
export function buildSeehaus(kit: Kit, without: readonly string[] = []): Part {
	const wanted = SEEHAUS_PARTS.filter((p) => !without.includes(p.name));
	const houses = made(together(kit, wanted, true));
	const garden = nearby('map', REACH, () => made(together(kit, wanted, false)));
	houses.object.name = 'seehaus';
	houses.object.add(garden.object);
	return {
		...houses,
		update(frame) {
			houses.update(frame);
			garden.update(frame);
		},
		dispose() {
			houses.dispose();
			garden.dispose();
		}
	};
}

/** Walls and roofs belong to the city's outline and are always there. */
const WALLS = ['house', 'barn'];
/** The houses, or the garden without them, one thing after the other. */
function* together(kit: Kit, wanted: readonly Named[], walls: boolean): Generator<void, Part> {
	const things: Thing[] = [];
	for (const { name, build, grow } of wanted)
		if (WALLS.includes(name) === walls)
			things.push(yield* pause(grow ? yield* grow(kit) : build(kit)));
	return joined(things);
}
/** Each by itself, for a city in which the garden comes and goes (lake/sites.ts). */
export const housesOnly = (kit: Kit) => together(kit, SEEHAUS_PARTS, true);
export const gardenOnly = (kit: Kit) => together(kit, SEEHAUS_PARTS, false);

/** Metres from the lake at which a full garden is no more than its trees. */
const REACH = 2200;

function joined(parts: readonly Thing[]): Part {
	const object = new Group();
	object.add(...parts.map((p) => p.object));
	return {
		layer: 'map',
		object,
		update(frame) {
			const share = crowdNow(frame.air);
			for (const part of parts) part.update(frame, share);
		},
		dispose() {
			for (const part of parts) part.dispose();
		}
	};
}
