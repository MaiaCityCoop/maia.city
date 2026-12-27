// The door between the city and a module: which version, which words, how a message is laid out and
// how much of everything. A module is a .wasm file, or a script that runs in QuickJS inside WASM;
// both see the same numbers, and the city sees nothing but numbers. munich/modules/README.md says
// how to use it. Words are only ever added at the end of a list, for a module knows their places.
export const ABI = 1;

/** The city's surfaces by name, then what games are made of besides. */
export const MATERIALS = [
	...['brick', 'plaster', 'stucco', 'sandstone', 'ashlar', 'setts', 'slabs', 'granite', 'asphalt'],
	...['tiles', 'copper', 'zinc', 'oak', 'floorboards', 'parquet', 'solnhofen', 'marbleRed'],
	...['marbleGrey', 'marbleWhite', 'gold', 'gravel', 'lawn', 'bark', 'velvet'],
	...['paint', 'lacquer', 'steel', 'chrome', 'rubber', 'plastic', 'cloth', 'leather', 'chalk'],
	...['rope', 'skin', 'glow']
] as const;

/** What a shape is put together from. */
export const PIECES = ['box', 'cylinder', 'ball', 'ring', 'lathe', 'net', 'board', 'tube'] as const;

/** What people do. The first ones go round for as long as nobody says otherwise, the rest is done
 * once and falls back to what went round before. */
export const CLIPS = [
	...['stand', 'walk', 'run', 'sit', 'think', 'ready', 'talk'],
	...['kick', 'throw', 'strike', 'backhand', 'serve', 'cheer', 'shake', 'pick', 'catch', 'jump'],
	...['reach']
] as const;
export const ROUND = 7;
/** Seconds after its start in which the foot, the hand or the paddle meets the ball. */
export const WHEN = {
	...{ kick: 0.3, throw: 0.5, strike: 0.3, backhand: 0.28, serve: 0.72 },
	...{ pick: 0.5, catch: 0.25, jump: 0.32 },
	/** Both hands at the height of a hip, half a metre before the feet: to lift, to put down. */
	reach: 0.45
} as const;

/** Numbers in a second of a sound's wave. */
export const RATE = 24000;
export const SOUNDS = [
	...['tick', 'tock', 'thud', 'bounce', 'kick', 'wood', 'stone', 'metal', 'net', 'whistle'],
	...['step', 'cheer', 'sigh', 'clap', 'bell', 'click', 'splash', 'swish', 'shout'],
	...['laugh']
] as const;

export type Material = (typeof MATERIALS)[number];
export type PieceName = (typeof PIECES)[number];
export type ClipName = (typeof CLIPS)[number];
export type SoundName = (typeof SOUNDS)[number];

/** 'grow' runs once and hands over a shape; 'play' has rules and a clock; 'view' shows words. */
export const KINDS = ['grow', 'play', 'view'] as const;
export type Kind = (typeof KINDS)[number];

/** Requests: `[what, how many numbers follow, ...numbers]`, one after the other, all as f64. */
export const OPS = {
	/** shape, pieces, then PIECE numbers and a list for each. */
	shape: 1,
	/** shape, material, colour, corners, triangles, x y z of each corner, three corners a triangle. */
	mesh: 2,
	/** thing, shape, colour or -1: makes it. */
	thing: 3,
	/** thing, x, y, z, yaw, pitch, roll, size */
	move: 4,
	/** thing */
	gone: 5,
	/** person, looks, shirt, trousers, shoes (-1: as they like) */
	person: 6,
	/** person, x, y, z, yaw */
	stand: 7,
	/** person, clip, speed */
	act: 8,
	/** person */
	leave: 9,
	/** thing, person or -1 for the player's own, hand (0 right, 1 left), x, y, z, yaw, pitch, roll */
	hold: 10,
	/** sound, x, y, z, loud, pitch */
	sound: 11,
	/** ours, theirs */
	score: 12,
	/** seconds, letters */
	say: 13,
	/** player, letters: what the one key does for them, none for nothing. To somebody who only looks
	 * on it is an invitation: the key joins the game. */
	offer: 14,
	/** player, x, z, yaw: their feet stay there, the stick is the game's */
	bind: 15,
	/** player */
	free: 16,
	/** player, eye x y z, look x y z, lens: a wish for the camera */
	look: 17,
	/** player: ends the wish */
	unlook: 18,
	/** player: the game is over for them */
	out: 19,
	/** row, letters: a line of a panel */
	line: 20,
	/** player: has played to the end and may keep what the manifest calls its `gift` */
	gift: 21,
	/** 0 thing or 1 person, its number, radius, height: nobody walks through it; radius 0 ends it.
	 * What somebody holds is never in the way, nor is anything for a player whose feet are bound. */
	solid: 22
} as const;
export type Op = keyof typeof OPS;

/** What each kind may ask for. */
export const MAY: Record<Kind, readonly Op[]> = {
	grow: ['shape', 'mesh', 'thing', 'move'],
	play: Object.keys(OPS) as Op[],
	view: ['line', 'say', 'score', 'look', 'unlook', 'offer', 'out']
};

/** Numbers of one piece before its own list: kind, material, colour, round, three sizes, place,
 * yaw, pitch, roll, and how many numbers its list has. */
export const PIECE = 14;

/** What the city hands in at the start: version, seed, steps a second, wide, high, deep, cells
 * across, cells deep, then the floor of every cell and how high something solid stands there. With
 * land around the place the same follows for that: metres around, below, cells across, deep, floors,
 * solids; a house there is six metres high. */
export const START = 8;
/** At every step: the step, how many players, and for each of them PLAYER numbers. */
export const STEP = 2;
/** number, plays (1) or only looks on (0), x, y, z, yaw, pitch, ahead, side, fast, key (1 pressed in
 * this step, a half while it is kept down), eye; then whether they pointed at something in the
 * picture in this step, with a mouse or a thumb, and the yaw and pitch of the way from their eye to
 * it, or from where `look` has put it. A thumb that points presses the key as well. */
export const PLAYER = 15;
export const PLAYERS = 4;

/** How much of everything. A module past one of these is told no, and stopped if it goes on. */
export const MOST = {
	/** Bytes of a .wasm file and of a script. */
	file: 2_000_000,
	script: 200_000,
	/** Memory: pages of 64 KB for a .wasm, bytes for a script's own things. */
	pages: 512,
	/** Places for functions in all tables of a .wasm together: they lie outside its memory. */
	places: 10_000,
	heap: 24_000_000,
	stack: 256_000,
	/** Numbers in the answer of the start and of one step. */
	first: 1_500_000,
	answer: 20_000,
	/** Requests in one step, and at the start. */
	requests: 600,
	begin: 4000,
	shapes: 64,
	pieces: 400,
	list: 128,
	things: 400,
	people: 24,
	/** Things and people that may come in one step once the game runs: each of them is work for the
	 * page, and whoever only sends them away again could go on for ever. */
	...{ newThings: 60, newPeople: 4 },
	sounds: 8,
	letters: 80,
	rows: 12,
	triangles: 120_000,
	/** Triangles of all shapes together, whether they are shown or not: 96 bytes each on the card. */
	library: 120_000,
	/** Metres around a place, and below it, that may belong to it as well. */
	...{ around: 40, below: 40 },
	/** Turns a script may take in a second of play and at the start; a turn is about 3,000 loops.
	 * Each step has its share: 15 with sixty steps a second, 90 with ten. */
	turns: 900,
	firstTurns: 4000,
	/** Requests that break a rule within ten seconds of play before the module is stopped. */
	broken: 200,
	/** Milliseconds: to be ready at all, to answer a step, and the share of a step it may work. */
	ready: 8000,
	late: 1500,
	share: 0.4,
	/** Milliseconds the page bears beyond that share of its own pictures before it stops a module
	 * whose requests keep it busy. */
	owed: 2000
} as const;

/** A place in the city that belongs to one module, in its own metres: x to the right, y up from its
 * floor, z towards whoever looks at it from the front. `turn` is clockwise, seen from above. */
export type Place = {
	at: readonly [x: number, z: number];
	/** Metres of its floor over the ground there: a roof. */
	up?: number;
	/** Radians. */
	turn: number;
	size: readonly [wide: number, high: number, deep: number];
	/** Metres around it and below its floor where its things may lie too, and where it is told who is
	 * there: the street into which a ball falls from a roof. */
	around?: number;
	below?: number;
	/** It brings a floor of its own, which people may walk on: on a roof, over a slope. */
	floor?: boolean;
	/** Metres round its middle where so many feet and its floor leave no herb and no bush. */
	bare?: number;
	/** Nobody leaves over its edge: a cage round a roof. */
	walls?: boolean;
};

/** Something solid in a place, in its own metres. `long`, `deep` are whole lengths. */
export type Solid = {
	what: string;
	at: readonly [x: number, z: number];
	size: readonly [long: number, tall: number, deep: number];
	turn?: number;
};

/** A way in where one cannot walk: stairs, a ladder, a lift. */
export type Way = {
	/** In the street, in the city's metres. */
	from: readonly [x: number, z: number];
	/** In the place, in its own metres. */
	to: readonly [x: number, z: number];
	up: string;
	down: string;
};

/** What a module says about itself: plain data, written by a person and read by the gate. */
export type Manifest = {
	name: string;
	abi: number;
	kind: Kind;
	by: string;
	says: string;
	licence: string;
	/** 'script' is plain JavaScript for QuickJS. */
	runs: 'wasm' | 'script';
	/** SHA-256 of the file, written by munich/modules/keep.ts. */
	print: string;
	/** Steps in a second of play. */
	steps: number;
	place: Place;
	/** Where the key begins the game, how far around, and what it says there; only for 'play'. */
	join?: { at: readonly [x: number, z: number]; near: number; says: string };
	stands?: readonly Solid[];
	way?: Way;
	/** Hours in which it is there; left out: always. */
	open?: readonly [from: number, to: number];
	/** Nobody plays it in rain or snow, nor while snow lies. */
	dry?: boolean;
	/** What whoever has played to the end finds again on the page, on this device only. */
	gift?: string;
};

export const STEPS = [10, 20, 30, 60] as const;
