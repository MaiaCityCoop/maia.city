// The lake of a city that comes as one goes (engine/stream), in five pieces that come and go by
// themselves: the shore with the water and the trees, which takes the place of the city's own ground
// there; the Seehaus, which takes that of its plain house; the boats; the beer garden; and whoever
// lives and walks there. Films, computers and small cities without tiles have all of it at once
// (index.ts).
import { Group } from 'three';
import type { Box } from '../../city/geo';
import { type Stands, standing } from '../mould';
import type { Offers } from '../move/offers';
import type { Frame, Part } from '../part';
import { type Parcel, seen } from '../parcel';
import type { Kit } from '../parts';
import { lent } from '../plants/lent';
import { floating } from '../play/boats';
import { spent } from '../play/boats/look/flotilla';
import type { Boating } from '../play/boats/ride/boating';
import { settle } from '../render/once';
import { pause } from '../render/queue';
import { living } from './life';
import { lakeCrowns } from './life/ways/crowns';
import type { LakeKit } from './parts';
import { BOX } from './place';
import { seam } from './seam';
import { railBodies } from './shore/bodies';
import { bank } from './shore/bank';
import { furniture } from './shore/furniture';
import { type Coming, type Ground, ground } from './shore/ground';
import { loadPlan, type Plan } from './shore/plan';
import { buildTrees } from './shore/trees';
import { buildWater } from './shore/water';
import { plantWood } from './shore/wood';
import { gardenOnly, housesOnly } from './seehaus';

const MB = 1e6;

/** What the tables, the counters and the huts of the beer garden take up. */
const GARDEN: Box = { minX: 1636, maxX: 1724, minZ: -2598, maxZ: -2502 };
/** The Seehaus and the barn. */
const HOUSES: Box = { minX: 1667, maxX: 1740, minZ: -2595, maxZ: -2380 };

const lakeKit = ({ scene, renderer, height, pass }: Kit, plan: Plan): LakeKit => ({
	...{ scene, renderer, height, pass, plan, inCity: true }
});

/** Several parts as one, each told of every frame. */
function together(name: string, layer: Part['layer'], parts: readonly Part[]): Part {
	const object = new Group();
	object.name = name;
	object.add(...parts.map((part) => part.object));
	return {
		...{ layer, object },
		update(frame: Frame) {
			for (const part of parts) part.update(frame);
		},
		dispose() {
			for (const part of parts) part.dispose();
		}
	};
}

function* trees(kit: LakeKit): Generator<unknown, Part> {
	return lent.trees ? yield* plantWood(kit, lent.trees) : buildTrees(kit);
}

type Shore = Part & Stands & Pick<Ground, 'there'>;
/** The lake itself. The frame that shows it is the first in which the city's ground gives way. */
function* shore(kit: Kit, plan: Plan, coming?: Coming): Generator<unknown, Shore> {
	const own = lakeKit(kit, plan);
	const parts: Part[] = [];
	const land = yield* pause(yield* ground(own, coming));
	parts.push(land);
	parts.push(yield* pause(yield* bank()));
	parts.push(yield* pause(yield* furniture(own)));
	// Nobody asks for the corners of what stands still once they are on the card. The trees keep
	// theirs: they belong to the city, and turn with the year.
	for (const { object } of parts) settle(object);
	yield;
	parts.push(yield* pause(yield* trees(own)));
	parts.push(yield* pause(buildWater(own)));
	const all = together('lake', 'map', parts);
	let crowns: ReturnType<typeof lakeCrowns> | undefined;
	return Object.assign(all, {
		there: land.there,
		indoors: { ...standing(railBodies(plan)), aloft: () => (crowns ??= lakeCrowns()) },
		dispose() {
			for (const part of parts) part.dispose();
			plan.texture.dispose();
		}
	});
}

/** The house by the lake, and the barn behind it. */
function* seehaus(kit: Kit): Generator<unknown, Part> {
	const part = yield* housesOnly(kit);
	part.object.name = 'Seehaus';
	settle(part.object);
	return part;
}

/** Whoever hires out the boats (guest/kinds/water/hire.ts). It is handed in: the lake lies there
 * without anybody who walks. */
type Moored = Parameters<Parameters<NonNullable<Offers['joins']>>[0]['moors']>[0];
export type Hiring = (boating: Boating) => Generator<unknown, Moored>;

/** The boats, those of the hire and those that take a guest, and what one needs to take one. */
function* boats(hiring: Hiring): Generator<unknown, Part & Offers> {
	const part = yield* floating();
	const hire = yield* hiring(part.boating);
	spent();
	part.object.add(hire.object!);
	part.object.name = 'boats';
	return {
		...part,
		joins: (guests) => guests.moors(hire),
		update(frame) {
			for (const offer of hire.offers) offer.to(frame.time, frame.air.hour);
			part.update(frame);
			hire.update(frame);
		},
		dispose() {
			hire.dispose();
			part.dispose();
		}
	};
}

/** The tables under the chestnuts, with everybody who sits there. */
function* garden(kit: Kit): Generator<unknown, Part> {
	const part = yield* gardenOnly(kit);
	part.object.name = 'beer garden at the lake';
	settle(part.object);
	return part;
}

/** All that comes and goes by itself at the lake; nothing without its file. */
export function lakeSites(file: string | undefined, hiring: Hiring): Parcel[] {
	if (!file) return [];
	let plan: Plan | undefined;
	let coming: Coming | undefined;
	let here: Shore['there'];
	const box: Box = BOX;
	return [
		{
			...{ name: 'lake', layer: 'map', box, first: 1, gives: 'lake and Seehaus', only: 'rest' },
			...{ weight: { card: 20 * MB, page: 9 * MB }, reach: seen(500, 900) },
			there(is) {
				seam.uLakeThere.value = is ? 1 : 0;
				here?.(is);
			},
			fetch: async (_, { eye, meadow }) => {
				coming = eye && meadow && { eye: { x: eye.x, z: eye.z }, meadow };
				plan = await loadPlan(file);
			},
			*build(kit) {
				const [own, from] = [plan!, coming];
				plan = coming = undefined;
				const land = yield* shore(kit, own, from);
				const { there, dispose } = land;
				here = there;
				land.dispose = () => {
					// Or the plan of all its ground would stay for as long as the city does.
					if (here === there) here = undefined;
					dispose.call(land);
				};
				return land;
			}
		},
		{
			...{ name: 'Seehaus', layer: 'map', box: HOUSES, build: seehaus },
			...{ gives: 'lake and Seehaus', only: 'houses' },
			...{ weight: { card: 3 * MB, page: 1 * MB }, reach: seen(700, 900) }
		},
		{
			...{ name: 'lake boats', layer: 'traffic', box, build: () => boats(hiring) },
			...{ weight: { card: 3 * MB, page: 2 * MB }, reach: seen(300, 600) }
		},
		{
			...{ name: 'lake garden', layer: 'map', box: GARDEN, build: garden },
			...{ weight: { card: 6 * MB, page: 3 * MB }, reach: seen(420, 600) }
		},
		{
			...{ name: 'lake life', layer: 'people', box, build: living },
			...{ weight: { card: 12 * MB, page: 5 * MB }, reach: seen(200, 200) }
		}
	];
}
