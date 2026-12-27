// How a shot is taken, as data: the lens and what is sharp in it, exposure, colour, what is on the
// glass, how the camera is carried, whom it follows, and which real lights are turned. Everything is
// optional: a shot without `take` looks as it always did. `takenAt` works out one second of it from
// nothing but that second, so a film replays alike.
import { type Carriage, swayAt } from '../engine/lens/carry';
import { resolve, type Turned } from '../engine/lens/lights';
import { marksAt, type Moving, numberAt } from '../engine/lens/moving';
import { farBlur, fovOf, mmOf, openFor, pull } from '../engine/lens/optics';
import { poseAt } from './path';
import type { Shot } from './types';

export type V3 = [number, number, number];
export type { Moving };

/** Somebody or something that moves, by the number it has in its part of the city. */
export type Who = { kind: 'person' | 'vehicle' | 'tram' | 'boat' | 'bird'; number: number };

/**
 * What is sharp: metres, whatever the camera looks at, a place (its height over the ground), or
 * somebody, who then stays sharp wherever they go.
 */
export type Focus = number | 'look' | { at: V3 } | Who;

export type Lens = {
	/** Focal length on a picture 36 mm wide: 24 is wide, 50 like an eye, 135 far. Wins over `fov`. */
	mm?: Moving<number>;
	/** The f-number: 1.4 is wide open, 16 nearly shut. Without it everything is sharp. */
	stop?: Moving<number>;
	focus?: Moving<Focus>;
	/** Degrees the shutter is open in each 24th of a second. 180 is cinema, 90 keeps a ride sharp. */
	shutter?: number;
};

export type Exposure = {
	/** Stops lighter (above 0) or darker than the city's own exposure. */
	stops?: Moving<number>;
	/**
	 * The second of the shot whose exposure is kept while the hour goes on. The eye still opens in the
	 * shade and closes before a bright sky, a little more than half as far as it does by itself.
	 */
	held?: number;
};

export type Colour = {
	/** -1 is as cold as film is under a blue sky, 1 as warm as by candlelight. */
	lights?: number;
	shadows?: number;
	/** 1 as the city is, 0.8 soft, 1.3 hard. */
	contrast?: number;
	/** Below 0 the dark closes until nothing is left in it, above 0 it lifts into milk. -1 to 1. */
	black?: number;
	/** 1 as the city is, 0 grey. */
	colourful?: number;
	/** One colour that stays as strong as this, whatever happens to the others; hue in degrees. */
	keeps?: { hue: number; wide?: number; strong?: number };
	/** 1 is a fast film at night. */
	grain?: number;
	/** The red breath around a lamp, where light went through the film and came back. */
	halation?: number;
};

export type Glass = {
	/** Rain that runs down the front of the lens, as soft as its opening makes it: 0 to 1. */
	drops?: Moving<number>;
	/**
	 * Metres to a window pane, and the drops run down that instead. Focus on the same distance and the
	 * whole street stands in each of them, upside down.
	 */
	pane?: number;
	/** Breath and cold that creep in from its edge: 0 to 1. */
	mist?: Moving<number>;
	/** Sun caught in the fine scratches of the glass: which way they run, in degrees, how strongly. */
	scratch?: { angle: number; strong: number };
};

/** `much` makes the movement of a way of carrying larger or smaller; 1 is how it really is. */
export type Carried = { how: Carriage; much?: number };

/** The camera goes with somebody; the shot's keys then only tell the lens where nobody is found. */
export type Follow = {
	who: Who;
	/** Metres over the ground they are on: 0.35 is the height of a tram's wheels, always. */
	height: number;
	/** Metres behind their middle (below 0 in front) and to their right. */
	back: number;
	side: number;
	/** Where it looks: metres over their ground, and in front of their middle. */
	at?: readonly [height: number, ahead: number];
	/** Metres of rope: how late the camera swings round in a curve. */
	rope?: number;
};

export type Light =
	/** Real lights within some metres of a place or of somebody: 0 off, 1 as they are, 4 the most. */
	| { turn: 'window' | 'lamp' | 'vehicle'; at: V3 | Who; within?: number; much: Moving<number> }
	/** The moon stands where it does at another hour of the night. */
	| { turn: 'moon'; hour: Moving<number> }
	/** One stroke of lightning at a second of the shot, over a place; the storm's own are off. */
	| {
			turn: 'lightning';
			second: number;
			towards: readonly [x: number, z: number];
			strong?: number;
	  };

export type Take = {
	lens?: Lens;
	exposure?: Exposure;
	colour?: Colour;
	glass?: Glass;
	carried?: Carried;
	follow?: Follow;
	lights?: readonly Light[];
};
export type Taking = Shot & { take?: Take };

/** Where somebody is now: absolute metres, clockwise from north, half their length, metres gone. */
export type Spot = {
	x: number;
	y: number;
	z: number;
	heading: number;
	speed: number;
	half: number;
	gone: number;
};
/** What a camera asks of the city. `where` answers for `back` metres behind on somebody's own way. */
export type Ground = {
	height(x: number, z: number, over?: number): number;
	where?(who: Who, back: number): Spot | null;
};

/** Where a camera stands, in absolute metres; `roll` tips it to the left, in radians. */
export type Stand = { eye: V3; look: V3; fov: number; roll: number };
export type Taken = Stand & {
	second: number;
	/** The shot's own number for everything that is left to chance. */
	seed: number;
	/** Where the camera stood when the shutter opened; null when nothing moved or it never opens. */
	opened: Stand | null;
	/** What goes along with the camera and is not swept: a ball, and how far it went meanwhile. */
	along: { at: V3; within: number; moved: V3 } | null;
	/** Metres to what is sharp, and the radius of a far point in heights of the picture. */
	sharp: { metres: number; far: number; stop: number } | null;
	stops: number;
	held: number | null;
	colour: Colour | null;
	drops: number;
	/** Metres to the pane they are on; null for the front of the lens. */
	pane: number | null;
	mist: number;
	scratch: { angle: number; strong: number } | null;
	lights: Turned;
};

/** The nearest a lens is ever set to, in metres. */
const NEAREST = 0.3;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (a: V3) => Math.sqrt(dot(a, a));

function seedOf(id: string): number {
	let h = 7;
	for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
	return h % 9973;
}

/** Metres the camera has gone since the shot began, ten times a second; one table a shot. */
const tables = new WeakMap<Shot, Float32Array>();
function goneAt(shot: Shot, second: number): number {
	let table = tables.get(shot);
	if (!table) {
		table = new Float32Array(Math.ceil(shot.lasts * 10) + 2);
		let last = poseAt(shot, 0).eye;
		for (let i = 1; i < table.length; i++) {
			const { eye } = poseAt(shot, i / 10);
			table[i] = table[i - 1]! + long(sub(eye, last));
			last = eye;
		}
		tables.set(shot, table);
	}
	const u = Math.min(Math.max(second * 10, 0), table.length - 1.001);
	const i = Math.floor(u);
	return table[i]! + (table[i + 1]! - table[i]!) * (u - i);
}

/** Beside, behind or in front of somebody, `back` metres ago on their way. */
function beside(follow: Follow, ground: Ground, ago: number, fov: number): Stand | null {
	const { who, height, back, side, at = [1.4, 0], rope = 0 } = follow;
	const spot = ground.where?.(who, ago);
	if (!spot) return null;
	let { heading } = spot;
	const then = rope > 0 ? ground.where!(who, ago + rope) : null;
	// On a rope the camera looks along the line from where they were to where they are.
	if (then && Math.hypot(spot.x - then.x, spot.z - then.z) > rope * 0.2)
		heading = Math.atan2(spot.x - then.x, then.z - spot.z);
	const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
	const by = (ahead: number, right: number, up: number): V3 => [
		spot.x + sin * ahead + cos * right,
		spot.y + up,
		spot.z - cos * ahead + sin * right
	];
	return { eye: by(-back, side, height), look: by(at[1], 0, at[0]), fov, roll: 0 };
}

/** Moves a camera as its carriage does: along its own axes, then a small turn of the head. */
function carried(stand: Stand, by: Carried, going: [number, number, number, number]): Stand {
	const { eye, look } = stand;
	const { how, much = 1 } = by;
	const s = swayAt(how, ...going);
	const way = sub(look, eye);
	const far = long(way) || 1;
	const flat = Math.hypot(way[0], way[2]) || 1e-6;
	const right: V3 = [-way[2] / flat, 0, way[0] / flat];
	const [fx, fz] = [way[0] / flat, way[2] / flat];
	const [x, y, z] = [s.x * much, s.y * much, s.z * much];
	const at: V3 = [eye[0] + right[0] * x + fx * z, eye[1] + y, eye[2] + right[2] * x + fz * z];
	const [turn, tilt] = [s.yaw * much * far, s.pitch * much * far];
	return {
		...stand,
		eye: at,
		look: [
			at[0] + way[0] + right[0] * turn,
			at[1] + way[1] + tilt * (flat / far),
			at[2] + way[2] + right[2] * turn
		],
		roll: stand.roll + s.roll * much
	};
}

/** The camera at a second of the shot, or `early` seconds before it. */
function standAt(shot: Taking, second: number, ground: Ground, early = 0): Stand {
	const { take } = shot;
	const t = second - early;
	const pose = poseAt(shot, t);
	const over = ([x, y, z]: V3): V3 => [x, y + ground.height(x, z, y), z];
	const fov = take?.lens?.mm === undefined ? pose.fov : fovOf(numberAt(take.lens.mm, t));
	const now = take?.follow ? ground.where?.(take.follow.who, 0) : null;
	const ago = (now?.speed ?? 0) * early;
	const with_ = take?.follow ? beside(take.follow, ground, ago, fov) : null;
	const stand = with_ ?? { eye: over(pose.eye), look: over(pose.look), fov, roll: 0 };
	if (!take?.carried) return stand;
	const gone = now ? now.gone - ago : goneAt(shot, t);
	const pace = now ? now.speed : (goneAt(shot, t + 0.1) - goneAt(shot, t - 0.1)) / 0.2;
	return carried(stand, take.carried, [t, gone, pace, seedOf(shot.id)]);
}

/** Metres to a thing along the way one looks: what lies beside the middle is no farther. */
function metresTo(focus: Focus, { eye, look }: Stand, ground: Ground): number {
	if (typeof focus === 'number') return Math.max(focus, NEAREST);
	const way = sub(look, eye);
	const far = long(way);
	let at: V3 | null = null;
	if (typeof focus === 'object' && 'at' in focus) {
		const [x, y, z] = focus.at;
		at = [x, y + ground.height(x, z, y), z];
	} else if (typeof focus === 'object') {
		const spot = ground.where?.(focus, 0);
		if (spot) at = [spot.x, spot.y + 1.5, spot.z];
	}
	return Math.max(at ? dot(sub(at, eye), way) / far : far, NEAREST);
}

function sharpAt(shot: Taking, second: number, stand: Stand, ground: Ground): Taken['sharp'] {
	const lens = shot.take!.lens;
	if (lens?.stop === undefined) return null;
	const stop = Math.max(numberAt(lens.stop, second), 0.7);
	const { from, to, share } = marksAt<Focus>(lens.focus ?? 'look', second);
	const [a, b] = [metresTo(from, stand, ground), metresTo(to, stand, ground)];
	const metres = pull(a, b, share);
	return { metres, stop, far: farBlur(mmOf(stand.fov), stop, metres) };
}

const same = (a: Stand, b: Stand) =>
	a.fov === b.fov &&
	Math.abs(a.roll - b.roll) < 1e-7 &&
	[0, 1, 2].every(
		(k) => Math.abs(a.eye[k]! - b.eye[k]!) + Math.abs(a.look[k]! - b.look[k]!) < 1e-6
	);

/** Whoever is followed goes along with the camera: a ball around them, half as long as they are. */
function alongAt({ take }: Taking, ground: Ground, early: number): Taken['along'] {
	const spot = take?.follow ? ground.where?.(take.follow.who, 0) : null;
	if (!spot) return null;
	const before = ground.where!(take!.follow!.who, spot.speed * early) ?? spot;
	return {
		at: [spot.x, spot.y, spot.z],
		within: Math.max(spot.half * 1.1, 1.2),
		moved: [spot.x - before.x, spot.y - before.y, spot.z - before.z]
	};
}

/**
 * Everything the camera does at a second of a shot, or null for a shot that says nothing of it.
 * `frame` is how long this picture stands: a 24th of a second in the film tool, `dt` on a page.
 */
export function takenAt(
	shot: Taking,
	second: number,
	ground: Ground,
	frame?: number
): Taken | null {
	const { take } = shot;
	if (!take) return null;
	const stand = standAt(shot, second, ground);
	const early = openFor(take.lens?.shutter ?? 0, frame);
	const opened = early > 0 ? standAt(shot, second, ground, early) : null;
	const { exposure, glass } = take;
	return {
		...stand,
		second,
		seed: seedOf(shot.id),
		opened: opened && !same(opened, stand) ? opened : null,
		along: alongAt(shot, ground, early),
		sharp: sharpAt(shot, second, stand, ground),
		stops: numberAt(exposure?.stops ?? 0, second),
		held: exposure?.held ?? null,
		colour: take.colour ?? null,
		drops: numberAt(glass?.drops ?? 0, second),
		pane: glass?.pane ?? null,
		mist: numberAt(glass?.mist ?? 0, second),
		scratch: glass?.scratch ?? null,
		lights: resolve(take.lights, second, ground)
	};
}
