// The northern walk of a city that comes as one goes (engine/stream): its ground stretch by stretch,
// and what grows, stands and walks on it, each around the eye and each gone again by itself. Until a
// stretch is there the city's own ground lies in its place, with the walk's trees on the same land.
import { Group } from 'three';
import type { Box } from '../../../city/geo';
import type { Offers } from '../../move/offers';
import type { Part } from '../../part';
import type { Kit } from '../../parts';
import { type Parcel, seen } from '../../parcel';
import type { Standing } from '../solid';
import { garden, ground, type Making, people, type Piece, stuff, undergrowth } from '.';
import { type Walk, walkOf } from './opened';
import { between, HOME, STRETCHES, stretchOf, walkSeam } from './plan';

const MB = 1e6;
/** Metres from spot to spot along the walk and across it: whoever is near one is near the walk. */
const APART = 80;

/** What the walk lies in between two of its rows. */
function boxOf(north: number, south: number): Box {
	const rows = [between(HOME, north), between(HOME, south)];
	rows.push(...HOME.filter(([z]) => z > north && z < south).map((row) => [...row]));
	return {
		...{ minX: Math.min(...rows.map(([, west]) => west!)), minZ: north },
		...{ maxX: Math.max(...rows.map(([, , east]) => east!)), maxZ: south }
	};
}
const ALL = boxOf(HOME.at(-1)![0], HOME[0]![0]);

function spotsOf(): [number, number][] {
	const out: [number, number][] = [];
	for (let z = ALL.minZ; z <= ALL.maxZ; z += APART) {
		const [, west, east] = between(HOME, z) as [number, number, number];
		const n = Math.ceil((east - west) / APART);
		for (let k = 0; k <= n; k++) out.push([west + ((east - west) * k) / n, z]);
	}
	return out;
}
const SPOTS = spotsOf();

/** The walk this city's height knows; it is read when the page opens (opened.ts). */
function known({ height }: Kit): Walk {
	const walk = walkOf(height);
	if (!walk?.sown) throw new Error('nobody has read the map for the walk');
	return walk;
}

function* one(layer: Part['layer'], making: Making): Generator<void, Part> {
	const piece = yield* making;
	return Object.assign(piece, { layer });
}

/** Benches, lamps, bicycles and blankets, and the beer garden before the Muffathalle. */
function* things(kit: Kit): Generator<void, Part & Offers> {
	const walk = known(kit);
	let guests: Standing | undefined;
	const all: Piece[] = [yield* stuff(walk, kit.baked, (them) => void (guests = them))];
	yield;
	all.push(yield* garden(walk));
	const object = new Group();
	object.name = 'things on the Isar walk, north';
	object.add(...all.map((piece) => piece.object));
	return {
		...{ layer: 'map', object },
		indoors: { floor: () => null, free: () => null, solids: () => guests?.solids?.() ?? null },
		update: (frame) => {
			for (const piece of all) piece.update(frame);
		},
		dispose: () => {
			for (const piece of all) piece.dispose();
		}
	};
}

const stretch = (k: number): Parcel => {
	const [north, south] = stretchOf(k);
	return {
		...{ name: `Isar walk, north ${k + 1}`, layer: 'map', box: boxOf(north, south), first: 1 },
		...{ weight: { card: 3 * MB, page: 1 * MB }, reach: seen(460, 700) },
		there: (is) => {
			const bits = walkSeam.uWalkThere.value;
			walkSeam.uWalkThere.value = is ? bits | (1 << k) : bits & ~(1 << k);
		},
		build: (kit) => one('map', ground(known(kit), [north, south]))
	};
};

export const northSites = (): Parcel[] => [
	...Array.from({ length: STRETCHES }, (_, k) => stretch(k)),
	{
		...{ name: 'things on the Isar walk, north', layer: 'map', box: ALL, spots: SPOTS },
		...{ weight: { card: 4 * MB, page: 3 * MB }, reach: seen(420, 420) },
		...{ gives: 'Isar walk, north', build: things }
	},
	{
		...{ name: 'undergrowth of the Isar walk, north', layer: 'map', box: ALL, spots: SPOTS },
		...{ weight: { card: 4 * MB, page: 4 * MB }, reach: seen(160, 160) },
		build: (kit) => one('map', undergrowth(known(kit)))
	},
	{
		...{ name: 'people on the Isar walk, north', layer: 'people', box: ALL, spots: SPOTS },
		...{ weight: { card: 8 * MB, page: 4 * MB }, reach: seen(360, 360) },
		...{ gives: 'people on the Isar walk, north' },
		build: (kit) => one('people', people(known(kit), kit))
	}
];
