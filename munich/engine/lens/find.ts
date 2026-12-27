// Where somebody is, by the number they have in their part of the city, for a camera that goes with
// them. Each answer is for the second the part stands at, and for `back` metres behind on the same
// way: a tram's tail lies on its rails, so a camera on a rope swings round as a trailer does.
import type { Spot } from '../../film/lens';
import type { People, Place } from '../people/table';
import { SIZE, TRAM } from '../traffic/sim/kinds';
import { carPose, newPose, type Pose, reach, tramPose } from '../traffic/sim/pose';
import type { World } from '../traffic/sim/world';

const pose = newPose();
const headingOf = (p: Pose) => Math.atan2(p.fx, -p.fz);

/** The middle of a tram; the world must already stand at the second that is filmed. */
export function tramSpot(world: World, number: number, back: number): Spot | null {
	const { now, trams } = world;
	const route = now.tramRoute[number];
	if (route === undefined || route === -1) return null;
	const sections = trams.sections[number]!;
	const p = tramPose(world, number, (sections - 1) / 2 + back / TRAM.section, TRAM.section, pose);
	return {
		...{ x: p.x, y: p.y, z: p.z, heading: headingOf(p) },
		speed: now.tramV[number]!,
		half: (sections * TRAM.section) / 2,
		gone: now.tramS[number]! + now.tramV[number]! * world.into - back
	};
}

/** A car, a bus or a bicycle. `back` metres are taken straight behind it. */
export function vehicleSpot(world: World, number: number, back: number): Spot | null {
	const { now, kinds, into } = world;
	const kind = kinds[number];
	if (!kind || now.path[number] === -1) return null;
	const p = carPose(world, number, kind, pose);
	return {
		...{ x: p.x - p.fx * back, y: p.y - p.fy * back, z: p.z - p.fz * back },
		heading: headingOf(p),
		speed: now.v[number]! + now.a[number]! * into,
		half: SIZE[kind].length / 2,
		gone: now.run[number]! + reach(world, number) - now.s[number]! - back
	};
}

const place: Place = { x: 0, y: 0, z: 0, heading: 0 };

/** Somebody on foot, or who stays where they are. Their way is a plain function of the second. */
export function personSpot(
	people: People,
	number: number,
	time: number,
	back: number
): Spot | null {
	const person = people.list[number];
	if (!person) return null;
	const pace = person.loop?.pace ?? 0;
	const { x, y, z, heading } = people.whereIs(number, pace ? time - back / pace : time, place);
	return { x, y, z, heading, speed: pace, half: 0.35, gone: person.start + pace * time - back };
}
