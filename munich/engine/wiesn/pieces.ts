// The Theresienwiese in a city that streams. The field and the hill of the Bavaria are the place and
// stand all year; the fair on it, its people and the inside of the one tent somebody is about to
// enter come and go by themselves, the fair with the season. Everywhere else one thing does all of
// it (index.ts). The rides and the floors are known all the time (../afar).
import { Group, type Object3D, type Texture, Vector3 } from 'three';
import type { Frame, Part } from '../part';
import type { Kit, Place } from '../parts';
import type { Solids } from '../move/solids';
import type { Indoors } from '../move/space';
import type { Piece } from '../stream/pieces';
import { FairPeople, festively } from './crowd';
import { gathered } from './crowd/places';
import { crowdAt, isOpen, lampsAt, runsAt } from './fest';
import { Field } from './field/ground';
import { groundMap } from './field/plan';
import { Halls, wantedHall } from './inside';
import { peopled } from './inside/life';
import { hallOf, tentAt } from './inside/plan';
import { fairThings, hillThings, onField } from './layout';
import { fairGlows } from './look/glows';
import { fairLight, glowMap, skyFill } from './look/light';
import { signs } from './look/signs';
import { fairSkin, party } from './look/skin';
import { Yard } from './look/yard';
import { intoCity } from './ride/all';
import { Rides } from './rides';
import { wiesnSeam } from './seam';
import { SETBACK, type Tent, TENTS, toCity, toField } from './site';
import { shedsOn } from './stalls/closed';
import { stands } from './stands';
import { OwnMug } from './visit/mug';
import { glow } from './visit/tab';

/** Points along the central street, for the field is nearly a kilometre long. */
export const ALONG: readonly Place[] = [-460, -230, 0, 210].map((b) => toCity(0, b) as Place);
const NAME = 'Theresienwiese';

type Built = Generator<unknown, Part>;
type Own = Pick<Kit, 'height' | 'renderer' | 'scene' | 'asks'>;

/** A group in which everything is told in the field's own metres. */
function inField(name: string, ...things: Object3D[]): Group {
	const group = new Group();
	group.name = name;
	group.applyMatrix4(intoCity());
	group.matrixAutoUpdate = false;
	if (things.length) group.add(...things);
	return group;
}

const eye = new Vector3();
/** The eye in the field's metres, and how far one sees what is small. */
function seen({ camera, quality }: Frame): { eye: Vector3; reach: number } {
	const [a, b] = toField(camera.position.x, camera.position.z);
	eye.set(a, camera.position.y, b);
	return { eye, reach: quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : 1 };
}

/** The field and the hill, all year. */
export function* place({ height, asks }: Own): Built {
	const map = yield* groundMap();
	yield;
	const field = yield* Field.laid(height, map);
	yield;
	const hill = new Yard();
	yield* hillThings(hill, onField(height), asks);
	yield;
	const skin = fairSkin();
	const things = inField('hill of the Bavaria', yield* hill.building(skin, 'hall and Bavaria'));
	const object = new Group();
	object.name = NAME;
	object.add(field.object, things);
	return {
		layer: 'facades',
		object,
		update(frame) {
			// The city's own ground makes room in the frame in which this one is there.
			wiesnSeam.uWiesnThere.value = object.parent ? 1 : 0;
			fairLight.uFairFill.value = skyFill(frame.air, stands.fair);
			field.update(frame.air.season);
			const { eye, reach } = seen(frame);
			hill.see(eye, reach);
		},
		dispose() {
			wiesnSeam.uWiesnThere.value = 0;
			for (const gone of [field, hill, skin]) gone.dispose();
		}
	};
}

/** The rides that stand now, for those who sit in them (`people` below). */
let running: Rides | undefined;

/** Tents, booths, tables and rides. */
function* fair({ height }: Own): Built {
	const names: Texture = signs();
	yield;
	const light = glowMap(fairGlows());
	yield;
	const yard = new Yard();
	yield* fairThings(yard, onField(height));
	yield;
	const sheds: Solids = shedsOn(height);
	yield;
	const rides = new Rides(yard);
	yield* rides.raise(onField(height));
	const skin = fairSkin();
	const object = inField('Oktoberfest', yield* yard.building(skin, 'fair'));
	const indoors: Indoors = { floor: () => null, free: () => null, solids: () => sheds };
	running = rides;
	const part: Part & { indoors: Indoors } = {
		layer: 'people',
		object,
		indoors,
		update(frame) {
			const there = !!object.parent;
			const { air } = frame;
			if (there) [party.uSigns.value, fairLight.uFair.value] = [names, light];
			stands.up(part, there);
			party.uParty.value = there ? 1 : 0;
			party.uFull.value = there ? crowdAt(air.hour) : 0;
			fairLight.uFairOn.value = there ? lampsAt(air.hour, air.night) : 0;
			const { eye, reach } = seen(frame);
			yard.see(eye, reach);
			rides.update(frame, eye, runsAt(air.hour));
		},
		dispose() {
			stands.up(part, false);
			if (running === rides) running = undefined;
			for (const it of [party.uParty, party.uFull, fairLight.uFairOn]) it.value = 0;
			if (party.uSigns.value === names) party.uSigns.value = null;
			if (fairLight.uFair.value === light) fairLight.uFair.value = null;
			for (const gone of [yard, skin, names, light]) gone.dispose();
		}
	};
	return part;
}

/** Whoever walks there and sits in the rides. */
function* people({ height, renderer }: Own): Built {
	const folk = yield* gathered(height);
	yield;
	const dressed = yield* festively(height, folk);
	yield;
	const all = new FairPeople(renderer, dressed);
	yield;
	const rides = running;
	const riders = rides && (yield* rides.dress(all.chest, intoCity()));
	const object = new Group();
	object.name = 'people at the Oktoberfest';
	object.add(all.object);
	if (riders) object.add(riders.object);
	return {
		layer: 'people',
		object,
		update: (frame) => all.update(frame, crowdAt(frame.air.hour)),
		dispose() {
			rides?.alone();
			riders?.dispose();
			all.dispose();
		}
	};
}

const tentOf = (name: string): Tent => TENTS.find((t) => t.name === name)!;
/** All halls that stand, for the painted panes in the doors of their tents. */
const halls = new Set<Halls>();
const doors = () => Halls.doors([...halls], party.uInner.value);

/** The inside of one tent with everybody in it. */
function* hall({ height, renderer, scene }: Own, name: string): Built {
	const tent = tentOf(name);
	// Where everything stands in it is worked out once, and that alone fills a step.
	hallOf(tent);
	yield;
	const own = new Halls(renderer, onField(height), peopled);
	const mug = new OwnMug();
	const object = new Group();
	object.name = `in the tent ${name}`;
	object.add(inField('its hall', own.object), mug.object);
	yield* own.whole(tent);
	return {
		layer: 'people',
		object,
		update(frame) {
			if (object.parent) halls.add(own);
			doors();
			const { exposure = 0.5 } = scene?.userData.light ?? {};
			own.keep(frame, exposure);
			mug.update(frame.time, frame.quality, own.light);
			const { eye } = seen(frame);
			const inside = tentAt(eye.x, eye.z) === tent;
			glow.now = inside ? 0.8 * (own.light(tent)?.uniforms.uHallGain.value ?? 0) : 0;
		},
		dispose() {
			halls.delete(own);
			doors();
			glow.now = 0;
			mug.dispose();
			own.dispose();
		}
	};
}

/** Where somebody stands who is about to enter a tent or sits in it: the lid counts from here. */
const spots = ({ side, b, deep }: Tent): Place[] =>
	[-20, 10, deep / 2, deep - 10].map((in_) => toCity(side * (SETBACK + in_), b) as Place);

const open = (frame?: Frame): boolean => !!frame && isOpen(frame.air.season);
/** The tent of which the inside is wanted: the one somebody is in, or before whose door they are. */
let wished: Tent | undefined;
function wants(name: string, frame?: Frame): boolean {
	// First the fair, then the inside of a tent: from outside one would see nothing else.
	if (!running || !frame || !open(frame) || frame.above > 40) return false;
	const { x, z } = frame.camera.position;
	wished = wantedHall(...toField(x, z), wished);
	return wished?.name === name;
}

export const FAIR_PIECES: readonly Piece[] = [
	{ name: 'Oktoberfest', reach: 640, when: open, build: fair },
	{ name: 'people at the Oktoberfest', reach: 320, on: 'Oktoberfest', when: open, build: people },
	{
		name: 'hall of a tent',
		reach: 110,
		at: Object.fromEntries(TENTS.map((t) => [t.name, spots(t)])),
		when: (frame, id) => wants(id!, frame),
		build: hall
	}
];
