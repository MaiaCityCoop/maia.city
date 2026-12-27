// The Seehaus and its beer garden on the east shore of the Kleinhesseloher See, as one part.
import { Group, type Object3D } from 'three';
import type { Frame, Part } from '../../part';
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
function guests(kit: Kit): Thing {
	const crowd = new Crowd(kit);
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

export const SEEHAUS_PARTS: { name: string; build: (kit: Kit) => Thing }[] = [
	{ name: 'floor', build: () => new Floor() },
	{ name: 'furniture', build: () => new Furniture() },
	{ name: 'guests', build: guests },
	{ name: 'house', build: () => new House() },
	{ name: 'cover', build: () => new Cover() },
	{ name: 'lights', build: (kit) => new Lights(kit) },
	{ name: 'yard', build: () => new Yard() },
	{ name: 'barn', build: () => new Barn() },
	{ name: 'belongings', build: () => new Belongings() }
];

/** `without` leaves out parts by name, for whoever wants to look at one thing alone. */
export function buildSeehaus(kit: Kit, without: readonly string[] = []): Part {
	const wanted = SEEHAUS_PARTS.filter((p) => !without.includes(p.name));
	const houses = together(kit, (name) => WALLS.includes(name));
	const garden = nearby('map', REACH, () => together(kit, (name) => !WALLS.includes(name)));
	houses.object.name = 'seehaus';
	houses.object.add(garden.object);
	function together(kit: Kit, which: (name: string) => boolean): Part {
		return joined(wanted.filter((p) => which(p.name)).map((p) => p.build(kit)));
	}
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
