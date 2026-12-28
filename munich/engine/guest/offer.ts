// What it takes to give somebody a lift, laid over the plain type in move/ride.ts. A tram fills in
// nothing new; a car says that its doors open for whoever it stops for, a boat that one may take the
// oars. The walker reads only this, so a new vehicle never needs a change in the walker.
import type { Cabin, Door, Pose, Seat, Trip } from '../move/ride';

/** A place to be: a seat, a pole to hold, the rack of a bicycle, a bench in the stern. */
export type Place = Seat & {
	/** Eyes over the floor. Left out: those of somebody who sits, or who stands. */
	eye?: number;
	/** How far the head turns to either side, radians. Left out: all the way round. */
	turn?: number;
	/** Whoever takes it moves the thing: oars, pedals. */
	works?: boolean;
	/** Something to hold on to while standing, so a curve takes nobody off their feet. */
	holds?: boolean;
};

/** A way in. */
export type Way = Door & {
	/** The way out through it, radians to the left of ahead. Left out: square to its side. */
	turn?: number;
	/** The place it leads to at once. Left out: one stands behind the door and may walk about. */
	to?: number;
	/** Metres over the sill under which a head has to go. */
	high?: number;
	/** Seconds it takes to climb in. */
	takes?: number;
	/** Metres before the sill and behind it one goes straight through; a seat in the open has none. */
	gap?: number;
	/** Metres from the sill within which a foot must find ground: from a boat nobody jumps. */
	reach?: number;
	/** Only onto the pavement: nobody is let out of a car into the traffic. */
	kerb?: boolean;
};

export type Room = Omit<Cabin, 'doors' | 'seats'> & {
	doors: readonly Way[];
	seats: readonly Place[];
};

/** What passes between a guest and whoever drives. */
export type Word =
	/** One foot is on the sill; sits or stands inside; has come out and is clear of the door. */
	| 'climbs'
	| 'in'
	| 'out'
	/** Please let me out at the next place where you may. */
	| 'stop';

/** Anything one can ride in or on. Every `Ride` is one. */
export type Offer = {
	/** The same thing keeps its name for as long as it runs. */
	readonly id: string;
	readonly kind: string;
	/** What it is called where that is not its kind: a taxi is a car. */
	readonly sign?: string;
	/** Its seats may stand on their heads: eyes turn exactly as the body does. */
	readonly tumbles?: boolean;
	readonly cabins: readonly Room[];
	/** Where one of its bodies is; false while it is out of the world. */
	pose(time: number, body: number, out: Pose): boolean;
	trip(time: number, out: Trip): void;
	/** Seconds until it leaves the last stop there is, as move/ride.ts tells it. */
	ends?(time: number): number;
	/** Whether a door lets somebody through. Left out: as the trip says. */
	open?(time: number, body: number, door: number): boolean;
	/** Whether this one listens. A tram does not: it has its stops. */
	tell?(word: Word, time: number): void;
	/** Moves it by its guest's own arms or legs: ahead and to the right, -1 to 1. */
	work?(seat: number, ahead: number, side: number, dt: number, time: number): void;
	/** What the one key does for whoever sits here instead of getting them up, '' for nothing: at a
	 * table one orders with it. Then one gets up by walking off. */
	asks?(time: number): string;
	does?(word: string, time: number): void;
	/** Whether a foot may be put down here, on top of what the ground says. */
	lands?(x: number, y: number, z: number, time: number): boolean;
};

/** Whoever has something to offer near a place. Every `Rides` is one. */
export type Offers = {
	to(time: number, hour: number): void;
	near(time: number, x: number, y: number, z: number, r: number, out: Offer[]): number;
	/** The entrance one stands before, of something that goes by a clock of its own. */
	enters?(x: number, y: number, z: number): Entrance | null;
};

/** Where one asks for a ride before its doors are open: engine/guest/queue.ts. */
export type Entrance = {
	readonly offer: Offer;
	/** The way on foot from the street to where a seat stops, in the city's metres. */
	readonly way: readonly { x: number; y: number; z: number }[];
	/** Metres from the end of the way within which a door can be entered. */
	readonly reach: number;
	/** Whether it runs at all, and in words when it does. */
	runs(): boolean;
	readonly hours: string;
	/** Tells the offer another second, to look ahead. */
	to(time: number): void;
};

/** The way out of a door, radians to the left of ahead. */
export const outOf = ({ turn, side }: Way): number => turn ?? (side * Math.PI) / 2;

/** Which places one can only sit in: there is no floor to walk on. */
export const seated = (room: Room): boolean => room.floor.half < 0.5;
