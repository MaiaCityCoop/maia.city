// The boats of the Kleinhesseloher See: the hire with its piers and its hut, boats at their ropes,
// boats out on the lake, whoever helps one in, and the boat one rows or pedals oneself.
//
//   const boats = buildBoats(kit);       // a Part like any other
//   boats.boating.board(...)             // the ride: see ride/boating.ts
import { Matrix4, Object3D } from 'three';
import { nearby } from '../../lake/nearby';
import type { LakeKit } from '../../lake/parts';
import { HIRE, LEVEL } from '../../lake/place';
import type { Frame, Part } from '../../part';
import { chance } from '../../people/random';
import { made, pause } from '../../render/queue';
import { Crew, type Someone } from './crew/crew';
import { BERTHS, type Berth } from './lake/berths';
import { Fleet, howMany, roundsOf } from './lake/fleet';
import { floatMatrix, newFloat, onBoat } from './lake/float';
import { lieAt } from './lake/moored';
import { crews, Outing } from './lake/outing';
import { Own } from './lake/own';
import { Shorehand } from './lake/shorehand';
import { Flotilla, moulded } from './look/flotilla';
import { Ropes } from './look/ropes';
import { type Vessel, Vessels } from './look/vessels';
import { Wet } from './look/wet';
import { HOME } from './model/hire';
import { STERN } from './model/lines';
import { Boating } from './ride/boating';

export type Boats = Part & { boating: Boating };
const [HAND, SELF, GUESTS] = [0, 1, 2];
/** Metres from the eye up to which ropes are drawn. */
const ROPES = 60;
/** With every boat out, this share of the berths is empty. */
const EMPTY = 0.42;

/** Metres from the lake at which a white hull is a point of light, and no more is missed. */
const REACH = 1500;

export function buildBoats(_kit?: LakeKit): Boats {
	const fleet = new Fleet();
	const boating = new Boating(fleet);
	const seen = nearby('traffic', REACH, () => made(afloat(fleet, boating)));
	seen.object.name = 'boats';
	seen.object.userData.boating = boating;
	return { ...seen, boating };
}

/** The same for a lake that comes and goes (lake/sites.ts), one thing after the other. */
export function* floating(): Generator<void, Boats> {
	yield* roundsOf();
	const boating = yield* pause(new Boating(new Fleet()));
	yield* moulded();
	const part = yield* pause(yield* afloat(boating.fleet, boating));
	return { ...part, boating };
}

/** Everything one sees of them. */
function* afloat(fleet: Fleet, boating: Boating): Generator<void, Part> {
	const object = new Object3D();
	object.name = 'afloat';
	const flotilla = yield* pause(yield* Flotilla.launched(300, BERTHS.length + fleet.count));
	const vessels = new Vessels(flotilla);
	const ropes = new Ropes(64);
	const wet = new Wet();
	const people: Someone[] = [{ seed: 95 }, { seed: 508 }, ...crews(fleet)];
	const crew = yield* pause(new Crew(people));
	const outing = new Outing(fleet, vessels, GUESTS);
	const [own, hand] = [new Own(vessels), new Shorehand()];
	object.add(flotilla.object, ropes.mesh, crew.object, ...wet.meshes);
	const [house, home] = [
		flotilla.add('hire'),
		new Matrix4().makeTranslation(HOME.x, LEVEL, HOME.z)
	];
	const berthed = BERTHS.map((b, i) => vessels.add(b.kind, b.no, (i * 0.618) % 1));
	let last = -1;

	return {
		layer: 'traffic',
		object,
		update({ time, dt, camera, air }: Frame) {
			const eye = camera.position;
			const out = howMany(air.season, air.weather, air.hour);
			boating.out = out;
			flotilla.put(house, home, 0);
			crew.dress(air.season);
			crew.begin();
			BERTHS.forEach((b, i) => {
				if (i === boating.berth) return;
				if (boating.others?.mine(i)) vessels.hide(berthed[i]!);
				else if (i !== last && chance(i, 81) < (out / 30) * EMPTY) vessels.hide(berthed[i]!);
				else moor(b, i, berthed[i]!, vessels, ropes, time, air.wind, eye);
			});
			// A boat that was out with the player lies at its berth again from then on.
			if (boating.berth >= 0) last = boating.berth;
			outing.update(out, time, eye, crew, wet);
			const mine = boating.berth < 0 ? undefined : berthed[boating.berth];
			own.update(boating, mine, time, crew, SELF, wet);
			if (out)
				hand.update(dt, time, eye, guestOf(boating), boating.seated < 1 ? 1 : 0.4, crew, HAND);
			crew.end();
			wet.done();
			flotilla.done();
			ropes.done();
		},
		dispose() {
			for (const it of [flotilla, ropes, crew, wet]) it.dispose();
		}
	};
}

const float = newFloat();
const matrix = new Matrix4();
const from: [number, number, number] = [0, 0, 0];
const to: [number, number, number] = [0, 0, 0];

/** A boat at its berth with its ropes. */
function moor(
	b: Berth,
	i: number,
	vessel: Vessel,
	vessels: Vessels,
	ropes: Ropes,
	time: number,
	wind: number,
	eye: { x: number; y: number; z: number }
): void {
	floatMatrix(lieAt(b, i, time, wind, float), matrix);
	const far = Math.hypot(eye.x - float.x, eye.y - LEVEL, eye.z - float.z);
	vessels.show(vessel, matrix, far);
	if (far > ROPES) return;
	b.ties.forEach((tie, k) => {
		if (b.stern) onBoat(matrix, k ? -0.4 : 0.4, 0.44, STERN - 0.04, from);
		else if (b.kind === 'row') onBoat(matrix, 0, 0.94, 2.33, from);
		else onBoat(matrix, 0, 0.45, 1.66, from);
		to[0] = tie[0];
		to[1] = LEVEL + tie[1];
		to[2] = tie[2];
		ropes.hang(from, to, b.stern ? 0.78 : 0.95);
	});
}

const guest = { x: 0, z: 0, toX: 0, toZ: 0 };
/** Where a hand is wanted: beside a boat at a pier that somebody is just stepping into or out of. */
function guestOf(ride: Boating): typeof guest | null {
	const c = ride.craft;
	if (!c) return null;
	const spot = ride.seated < 1 ? berthSide(ride) : ride.landing();
	if (!spot || Math.abs(spot.y - LEVEL - HIRE.deck) > 0.01) return null;
	guest.x = spot.x;
	guest.z = spot.z;
	guest.toX = c.x;
	guest.toZ = c.z;
	return guest;
}
const side = { x: 0, y: 0, z: 0 };
function berthSide(ride: Boating): typeof side | null {
	const tie = BERTHS[ride.berth]?.ties[0];
	if (!tie) return null;
	side.x = tie[0];
	side.y = BERTHS[ride.berth]!.stern ? LEVEL + HIRE.deck : 0;
	side.z = tie[2];
	return side;
}
