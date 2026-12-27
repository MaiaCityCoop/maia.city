// Who watches over the derby from outside: the vans of the police at the kerb, from the opening of
// the gates until the last fan has gone.
import { LEVEL, toCity } from './frame';
import { DOORS, crowdSecond } from '../crowd/when';

/** A van in the stadium's own metres: its middle, and the way it looks. */
export type Van = { x: number; z: number; dx: number; dz: number };
/** They stand with the traffic: southwards on the main street, westwards in the one beside it. */
export const VANS: readonly Van[] = [
	{ x: 90.35, z: -45.2, dx: 0.012, dz: 1 },
	{ x: 90.3, z: -38.3, dx: -0.008, dz: 1 },
	{ x: 90.38, z: -31.6, dx: 0.02, dz: 1 },
	{ x: 89.6, z: 27.4, dx: -0.055, dz: 1 },
	{ x: -13.5, z: 66.95, dx: -1, dz: 0.01 },
	{ x: -20.4, z: 66.9, dx: -1, dz: -0.015 }
];
/** The roadway lies this much below the pavement. */
const ROAD = -0.1;

/** Whether they are there: they come before the first fan. */
export const watched = (hour: number, time: number): boolean =>
	crowdSecond(hour, time) !== null || crowdSecond(hour, time - DOORS / 5) !== null;

/** Where a van stands in the city. */
export function poseOf({ x, z, dx, dz }: Van) {
	const [a, b] = [toCity(x, z), toCity(x + dx, z + dz)];
	const long = Math.hypot(dx, dz);
	return {
		x: a[0],
		y: LEVEL + ROAD,
		z: a[1],
		fx: (b[0] - a[0]) / long,
		fy: 0,
		fz: (b[1] - a[1]) / long,
		steer: 0
	};
}

/** A point of a van, told as its models are: to the left, up from the road, and ahead. */
export function onVan({ x, z, dx, dz }: Van, left: number, up: number, ahead: number) {
	const long = Math.hypot(dx, dz);
	const [fx, fz] = [dx / long, dz / long];
	return [x + fz * left + fx * ahead, ROAD + up, z - fx * left + fz * ahead] as const;
}
