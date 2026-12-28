// The Eisbach wave of a city that comes as one goes (engine/stream): the place with its water, and
// everybody who surfs, waits and watches there. All that is long work is grown beside the page
// (grower.ts); here it becomes what one sees. Until the place stands the city's own ground and
// water lie there.
import { Group } from 'three';
import type { Season } from '../../film/types';
import { Moulds } from '../mould';
import type { Offers } from '../move/offers';
import { type Asked, type Parcel, seen } from '../parcel';
import type { Part } from '../part';
import type { Kit } from '../parts';
import type { Store } from '../play/surf/look/store';
import { People } from '../play/surf/scene/people';
import { once, settle } from '../render/once';
import { waveCut } from './bodies';
import type { Grove, Grower } from './grower';
import { placed } from './place';
import { lidOf } from './place/bridge';
import { gritTexture } from './place/grit';
import { geometryOf } from './place/made';
import { drawing } from './place/sheet';
import { HOME, southOf, waveSeam } from './seam';
import { flowing } from './water';
import { texturesOf } from './water/grain';
import type { Grain } from './water/grown';

const MB = 1e6;
const BOX = { minX: HOME.west, maxX: HOME.east, minZ: HOME.north, maxZ: southOf(HOME.west) };
/** The pictures of leaves are drawn at twice the side a small city keeps them at (render/carry.ts). */
const HALVED = 1;

/** Asks until the helper has done all of it; it does a piece each time. */
async function whole<T>(ask: () => Promise<T | null>): Promise<T> {
	for (;;) {
		const done = await ask();
		if (done !== null) return done;
		// Where no helper runs the page does it itself, and has to draw meanwhile.
		await new Promise((next) => setTimeout(next));
	}
}

type Ask = Asked<Grower>;
type Stuff = { grove: Grove; grit: Uint8Array; grain: Grain; season: Season };

type Turns = Parameters<typeof placed>[0]['turns'];
/** Asks for the leaves of another season until `it` is gone. Made out here: whatever is made inside
 * `standing` holds on to all that was given to it, megabytes that lie on the card already. */
const turning =
	(ask: Ask, height: Kit['height'], it: { gone: boolean }): Turns =>
	async (now, wear) => {
		const { leaves } = await whole(() => ask.grove(lidOf(height), now));
		if (!it.gone) wear(leaves);
	};

type Stands = {
	place: ReturnType<typeof placed>;
	water: ReturnType<typeof flowing>;
	bodies: Moulds;
	it: { gone: boolean };
};
function there({ place, water, bodies, it }: Stands): Part & Offers {
	const object = new Group();
	object.name = 'eisbach';
	object.add(place.object, water.object);
	return {
		...{ layer: 'map', object, indoors: bodies.indoors },
		update(frame) {
			bodies.near(frame);
			place.update(frame);
			water.update(frame);
		},
		dispose() {
			it.gone = true;
			place.dispose();
			water.dispose();
		}
	};
}

/** Bridge, walls, banks and wood with the water between them. */
function* standing(kit: Kit, ask: Ask, stuff: Stuff): Generator<unknown, Part & Offers> {
	const { renderer, height } = kit;
	const { grove, season } = stuff;
	const sharp = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
	const sheet = once(yield* drawing(sharp, HALVED));
	yield;
	const it = { gone: false };
	const place = placed(
		{
			...{ sheet, grit: once(gritTexture(stuff.grit, sharp)), leaves: grove.leaves },
			shapes: {
				...{ wood: geometryOf(grove.wood), solid: geometryOf(grove.solid) },
				earth: geometryOf(grove.earth)
			},
			...{ inCity, turns: turning(ask, height, it) }
		},
		season
	);
	// Wood, walls and banks stand still: nobody asks for their corners once they are on the card.
	settle(place.object);
	yield;
	const { matter, lean } = texturesOf(stuff.grain);
	const water = flowing({ matter: once(matter), lean: once(lean) }, renderer);
	yield;
	const bodies = new Moulds([yield* waveCut(height)], height);
	yield;
	return there({ place, water, bodies, it });
}
const inCity = () => true;

/** Everybody there, and the board one may take oneself. */
function* folk({ renderer }: Kit, ask: Ask, store: Store): Generator<unknown, Part & Offers> {
	const people = new People(store, renderer, (row) => ask.close(row));
	yield;
	return {
		...{ layer: 'people', object: people.object },
		joins: (guests) => guests.surfs(people.surfing),
		update: (frame) => people.update(frame),
		dispose: () => people.dispose()
	};
}

export function waveSites(ask: Ask): Parcel[] {
	let stuff: Stuff | undefined;
	let store: Store | undefined;
	return [
		{
			...{ name: 'Eisbach wave', layer: 'map', box: BOX, first: 1, gives: 'Eisbach wave' },
			...{ weight: { card: 13 * MB, page: 5 * MB }, reach: seen(420, 600) },
			there: (is) => void (waveSeam.uWaveThere.value = is ? 1 : 0),
			fetch: async ({ height }, { season }) => {
				const grove = await whole(() => ask.grove(lidOf(height), season));
				const grit = await whole(() => ask.grit());
				stuff = { grove, grit, grain: await whole(() => ask.grain()), season };
			},
			*build(kit) {
				const own = stuff!;
				stuff = undefined;
				return yield* standing(kit, ask, own);
			}
		},
		{
			...{ name: 'people at the Eisbach wave', layer: 'people', box: BOX },
			...{ weight: { card: 8 * MB, page: 4 * MB }, reach: seen(170, 170) },
			fetch: async () => void (store = await whole(() => ask.folk())),
			*build(kit) {
				const own = store!;
				store = undefined;
				return yield* folk(kit, ask, own);
			}
		}
	];
}
