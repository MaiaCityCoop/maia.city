// What a ride of the fair is for whoever wants to ride it: bodies with a place at every second,
// the seats in them, who else sits there, and what one walks on to get there. Everything is told
// in the ride's own frame: x along the lane, y up, z towards the street. No picture is made here.
import type { Matrix4 } from 'three';
import type { Place, Room, Way } from '../../guest/offer';
import type { V3 } from '../look/clay';

/** Something that carries people: x to its left, y up, z ahead. */
export type Body = { at(time: number, out: Matrix4): Matrix4 };
/** A body with a seat that nobody but the walker ever takes. */
export type Carrier = Body & {
	id: string;
	room: Room;
	/** Another room while one stands in it: before the slide one climbs a tower. */
	other?(time: number): Room | null;
	open(time: number, door: number): boolean;
};
/** Somebody else who rides. */
export type Mate = {
	body: Body;
	/** Where they sit, on the cushion, and where they look: radians to the left of ahead. */
	seat: V3;
	face?: number;
	seed: number;
	/** The number of the ride they are on at a second: with it others sit there. */
	round(time: number): number;
	/** Whether both arms are up in the air. */
	cheers?(time: number): boolean;
	/** Always there: whoever drives, or works a boat. */
	sure?: boolean;
	pose?: 'bar' | 'chain' | 'wheel' | 'mat' | 'rest' | 'horn' | 'rods';
};
/** What a foot stands on: the height over a place, or null beside it. */
export type Deck = (x: number, z: number) => number | null;
/** What stops a body: a box from the ground up, or a post. */
export type Block = { x: number; z: number; w: number; d: number; from: number; to: number };
/** Metres high, metres a second at the most, seconds aboard, the weight one feels at the most. */
export type Numbers = { high: number; pace: number; lasts: number; felt: number };

export type Riding = {
	/** Its name in site.ts, and what the walker's line calls it. */
	name: string;
	kind: string;
	sign: string;
	carriers: readonly Carrier[];
	mates: readonly Mate[];
	decks: readonly Deck[];
	blocks: readonly Block[];
	numbers: Numbers;
	/** Where hands and feet belong, told from the cushion: the right one first. */
	holds?: Holds;
	/** The way one takes on foot from the street to the first free seat. */
	way: readonly V3[];
};
export type Holds = {
	hands?: { at: V3; way: V3; thick: number; flat?: boolean };
	feet: V3;
};

/** From the floor to the cushion, and from there to the eyes. */
export const CUSHION = 0.45;
export const EYES = 0.77;

type Nook = {
	seat: V3;
	face?: number;
	/** How far the head turns. */
	turn?: number;
	doors: (Omit<Way, 'to' | 'takes'> & { takes?: number })[];
	size: V3;
	/** Metres from the cushion to the floor under it. */
	deep?: number;
};
/** A small room with one place in it. */
export function nook({ seat, face = 0, turn = 2.3, doors, size, deep = CUSHION }: Nook): Room {
	const up = seat[1] - deep;
	const place: Place = {
		...{ at: [seat[0], up, seat[2]], face, sit: true, single: true },
		...{ eye: deep + EYES, turn }
	};
	return {
		...{ width: size[0], height: size[1], length: size[2] },
		floor: { half: 0.34, back: -size[2] / 2, front: size[2] / 2, up, ceiling: 3 },
		doors: doors.map((d) => ({ takes: 2.2, reach: 2, ...d, to: 0 })),
		seats: [place],
		open: { front: false, back: false }
	};
}

type Span = readonly [number, number];
export const flat =
	(x: Span, z: Span, y: number): Deck =>
	(u, v) =>
		u >= x[0] && u <= x[1] && v >= z[0] && v <= z[1] ? y : null;
/** Steps or a ramp: `from` high at the first z, `to` at the second. */
export const slope =
	(x: Span, z: Span, from: number, to: number): Deck =>
	(u, v) => {
		const t = (v - z[0]) / (z[1] - z[0]);
		return u >= x[0] && u <= x[1] && t >= 0 && t <= 1 ? from + (to - from) * t : null;
	};
/** The same along x. */
export const slopeX =
	(x: Span, z: Span, from: number, to: number): Deck =>
	(u, v) =>
		slope(z, x, from, to)(v, u);
export const round =
	(r: number, y: number, inner = 0): Deck =>
	(u, v) => {
		const far = Math.hypot(u, v);
		return far <= r && far >= inner ? y : null;
	};
export const box = (x: Span, z: Span, to: number, from = 0): Block => ({
	...{ x: (x[0] + x[1]) / 2, z: (z[0] + z[1]) / 2 },
	...{ w: Math.abs(x[1] - x[0]) / 2, d: Math.abs(z[1] - z[0]) / 2, from, to }
});
/** The hoarding round a ride, open in front where people go in. */
export function fence([w, d]: Span, gap: Span): Block[] {
	const high = 1.1;
	return [
		box([-w, gap[0]], [d - 0.05, d + 0.05], high),
		box([gap[1], w], [d - 0.05, d + 0.05], high),
		box([w - 0.05, w + 0.05], [-d, d], high),
		box([-w - 0.05, -w + 0.05], [-d, d], high),
		box([-w, w], [-d - 0.05, -d + 0.05], high)
	];
}
