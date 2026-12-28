// People, and the street's furniture they use.
import { Group, type IUniform, Vector3 } from 'three';
import type { Season } from '../../film/types';
import type { Stands } from '../mould';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import type { Ask } from '../sound/asks/ask';
import { yardLife } from '../yards/life';
import { Guests, guests } from '../yards/life/guests';
import { yardSounds } from '../yards/life/sound';
import type { Thing } from './catalog';
import { crowdAt, SCENES } from './crowd';
import { farPeople, footShadows, Shown } from './far';
import { outIn, THIRD } from './few';
import type { Floor } from './floor';
import { halos, LampLight, lampsOf } from './lamplight';
import { Library, SHELF, table } from './library';
import { moulding } from './moulding';
import { posing, ROWS, WIDTH } from './motion/clips';
import { lend } from './lent';
import { Near, wearing } from './near';
import { pictureNumber, takePictures } from './pictures';
import { Waiters } from './plan/behind';
import { Courtesy, Standing } from './plan/courtesy';
import { restTown, settling, type townOf } from './plan/kept';
import { Seasons } from './seasons';
import { inBlocks, People } from './table';
import { Things } from './things';
import { lookOf, Wardrobe } from './wardrobe';
import { off } from '../render/off';
import { made, pause } from '../render/queue';

/** Everybody on their way, and how much of the crowd is out at this hour. */
type Walkers = { people: People; out: Float32Array };

/** Without its gateways nobody gets into a yard. */
const SHUT: ReturnType<typeof yardLife> = { people: [], things: [], doors: [] };

/** Who lives behind the gateways, all who are about in this city, those among them, and the table in
 * which each of them has a row. */
function* everybody(kit: Kit, { ways, people: known, floor }: ReturnType<typeof townOf>) {
	const [samples, loops] = [ways.at.length, ways.loops.length];
	const yards = kit.left?.has('gateways and yards') ? SHUT : yardLife(kit, ways, floor);
	yield;
	const about = outIn([...known, ...yards.people], kit.small);
	const people = yield* pause(new People(inBlocks([...about, ...guests()]), ways, kit.height));
	// Who lives in the yards walks on ways of their own, which the next to ask does not want.
	[ways.at.length, ways.loops.length] = [samples, loops];
	if (kit.small) yield* people.rest();
	return { yards, about, people };
}

/** Dresses everybody for a season, and says what each of them has on. All that takes long comes
 * first: the picture goes on meanwhile, and in it they change all at once. */
const dresser = (people: People, wardrobe: Wardrobe) =>
	function* (season: Season) {
		const { list } = people;
		const looks: ReturnType<typeof lookOf>[] = [];
		for (const p of list) if (looks.push(lookOf(p, season)) % 64 === 0) yield;
		const outfits = yield* pause(yield* wearing(looks, list.length, wardrobe));
		for (const [i, look] of looks.entries()) {
			const wet = list[i]!.loop ? 'rainy' : 'rainyStill';
			people.dress(i, look, pictureNumber(look.picture), pictureNumber(wet));
		}
		people.texture.needsUpdate = true;
		return outfits;
	};

type With = { library: Library; floor: Floor; uniforms: Record<string, IUniform> };
/** What stands along the streets. The light of its lamps comes last (`light`), for it lies on the whole
 * picture; `on` says whether the layer is to be seen. */
function* furnish(kit: Kit, list: Thing[], { library, floor, uniforms }: With) {
	const things = yield* pause(new Things(list, library, floor, kit.height, uniforms));
	const lamps = lampsOf(things);
	const shine = halos(lamps);
	const object = Object.assign(new Group(), { name: 'furniture' });
	object.add(things.object, shine);
	let leave: (() => void) | undefined;
	return {
		object,
		light(on: () => boolean) {
			// Without a lamp there is no step for their light either.
			if (lamps.count) leave = kit.pass(new LampLight(lamps, on));
		},
		update(frame: Frame) {
			things.update(frame);
			shine.visible = frame.air.night > 0.02;
		},
		dispose() {
			leave?.();
			things.dispose();
			off(shine);
		}
	};
}

type Crowd = Part & Stands & { asks: readonly Ask[]; walkers: Walkers };

export const buildPeople = (kit: Kit): Crowd => made(layPeople(kit));

/** The same step by step, so that the picture goes on meanwhile. */
export function* layPeople(kit: Kit): Generator<void, Crowd> {
	const asked = { baked: kit.baked, height: kit.height, list: kit.walls.list };
	const town = yield* settling(asked);
	const { things: placed, floor, bodies } = town;
	const { yards, about, people } = yield* everybody(kit, town);
	yield;
	if (kit.small) restTown(asked);
	// The traffic is there before them and has said who waits; a town that rests is not held for that.
	const waiters = new Waiters(people, town.behind ? { behind: town.behind } : town);
	const seated = yield* pause(new Guests(people, kit.scene));
	const courtesy = yield* pause(new Courtesy(people, { floor, bodies }));
	const standing = yield* pause(new Standing(about, kit.height));
	yield* moulding();
	const library = new Library(SHELF);
	const wardrobe = yield* pause(new Wardrobe(library));
	const dress = dresser(people, wardrobe);
	const crowd = new Float32Array(SCENES.length);
	const poses = yield* pause(table(yield* posing(), WIDTH, ROWS));
	const uniforms: Record<string, IUniform> = {
		uLibrary: { value: null },
		uPeople: { value: people.texture },
		uWays: { value: people.ways },
		uPoses: { value: poses },
		uRain: { value: 0 },
		uCrowd: { value: crowd },
		uEye: { value: new Vector3() }
	};
	const outfits = yield* pause(yield* dress('summer'));
	// The panes and cats of the yards belong to whoever lives there.
	const all = [...(kit.furnished ? [] : placed), ...yards.things];
	const furniture = yield* furnish(kit, all, { library, floor, uniforms });
	yield* floor.resting();
	// Filled before the table goes to the card, for whoever rides a tram: later, all is sent once more.
	const empty = yield* pause(SHELF.fill());
	uniforms.uLibrary!.value = yield* pause(library.texture());
	const pictures = yield* pause(takePictures(kit.renderer, library, wardrobe, uniforms));
	// Those who come later are the same people from afar (lent.ts).
	const taken = kit.small ? lend(pictures) : undefined;
	const near = new Near(people, library, outfits, uniforms, wardrobe.id('umbrella'));
	const object = Object.assign(new Group(), { name: 'people' });
	const shown = new Shown(people);
	const [far, feet] = [farPeople(shown, pictures, uniforms), footShadows(shown, uniforms)];
	object.add(near.object, far, feet, furniture.object);
	furniture.light(() => object.visible);
	const seasons = new Seasons(dress, !!kit.small);
	return {
		indoors: standing.indoors,
		// Whoever walks stops whoever runs into them (move/passers.ts).
		walkers: { people, out: crowd },
		asks: [yardSounds(yards.doors)],
		layer: 'people',
		object,
		update(frame) {
			near.outfits =
				seasons.turn(frame.air.season, frame.dt, frame.camera.position) ?? near.outfits;
			const rain = frame.air.rain + frame.air.snowfall * 0.25;
			uniforms.uRain!.value = rain;
			(uniforms.uEye!.value as Vector3).copy(frame.camera.position);
			crowdAt(frame.air, crowd);
			// A weak card gets a third of them; whoever is out stays the same person.
			if (frame.quality === 'low') for (let i = 0; i < crowd.length; i++) crowd[i]! *= THIRD;
			seated.update();
			standing.update(crowd);
			waiters.update(frame);
			courtesy.update(frame);
			near.update(frame, crowd, rain);
			shown.update(frame, crowd);
			furniture.update(frame);
		},
		dispose() {
			near.dispose();
			furniture.dispose();
			off(far, feet);
			for (const kept of [pictures, people, poses, uniforms.uLibrary!.value]) kept.dispose();
			taken?.();
			empty();
		}
	};
}
