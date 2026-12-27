// How a place answers. From its size and what its walls are made of follow the first echoes, one by
// one from mirrored rooms, and the tail behind them, as long and as loud in each octave as the
// formulas of room acoustics say. Nothing here was recorded anywhere.
import { dice, filters } from './tools';

/** Share of a sound that is lost at a touch, at 125, 250, 500, 1000, 2000 and 4000 Hz. */
type Stuff = readonly [number, number, number, number, number, number];
const STUFF = {
	facade: [0.14, 0.11, 0.1, 0.1, 0.12, 0.14],
	stone: [0.02, 0.02, 0.03, 0.04, 0.05, 0.06],
	tile: [0.02, 0.02, 0.03, 0.03, 0.04, 0.05],
	paving: [0.03, 0.03, 0.04, 0.06, 0.08, 0.1],
	wood: [0.16, 0.12, 0.1, 0.08, 0.07, 0.08],
	hedge: [0.3, 0.4, 0.6, 0.75, 0.85, 0.9],
	grass: [0.11, 0.26, 0.6, 0.69, 0.85, 0.9],
	water: [0.01, 0.01, 0.01, 0.015, 0.02, 0.025],
	sky: [1, 1, 1, 1, 1, 1]
} as const satisfies Record<string, Stuff>;
type Matter = keyof typeof STUFF;

export type Room = {
	/** Metres across, along and up. */
	size: readonly [number, number, number];
	sides: Matter;
	ends: Matter;
	floor: Matter;
	above: Matter;
	/** Square metres of open window that people, benches, curtains and chapels add up to. */
	soft: number;
};

/** Streets have a roof that swallows everything: the sky. */
export const ROOMS = {
	field: { ...at(220, 300, 25, 400), sides: 'hedge', ends: 'hedge', floor: 'grass', above: 'sky' },
	lake: { ...at(300, 600, 18, 600), sides: 'hedge', ends: 'hedge', floor: 'water', above: 'sky' },
	lane: { ...at(6, 70, 16, 20), sides: 'facade', ends: 'sky', floor: 'paving', above: 'sky' },
	street: { ...at(17, 150, 20, 120), sides: 'facade', ends: 'sky', floor: 'paving', above: 'sky' },
	square: {
		...at(52, 100, 22, 300),
		sides: 'facade',
		ends: 'facade',
		floor: 'paving',
		above: 'sky'
	},
	yard: { ...at(16, 20, 18, 20), sides: 'facade', ends: 'facade', floor: 'paving', above: 'sky' },
	passage: { ...at(5, 28, 4.5, 4), sides: 'stone', ends: 'sky', floor: 'paving', above: 'stone' },
	station: {
		...at(17, 120, 5.2, 210),
		sides: 'tile',
		ends: 'tile',
		floor: 'paving',
		above: 'tile'
	},
	tunnel: {
		...at(6.5, 260, 5.8, 70),
		sides: 'stone',
		ends: 'sky',
		floor: 'paving',
		above: 'stone'
	},
	hall: { ...at(22, 44, 8, 420), sides: 'wood', ends: 'wood', floor: 'wood', above: 'stone' },
	chapel: { ...at(9, 28, 17, 170), sides: 'stone', ends: 'stone', floor: 'stone', above: 'stone' },
	cathedral: {
		...at(38, 99, 31, 2100),
		sides: 'stone',
		ends: 'stone',
		floor: 'stone',
		above: 'stone'
	},
	cabin: { ...at(2.3, 9, 2.2, 14), sides: 'tile', ends: 'tile', floor: 'wood', above: 'wood' }
} as const satisfies Record<string, Room>;
export type RoomName = keyof typeof ROOMS;

function at(wide: number, long: number, high: number, soft: number) {
	return { size: [wide, long, high] as const, soft };
}

const BANDS = [125, 250, 500, 1000, 2000, 4000] as const;
/** What a metre of air takes from each octave. */
const AIR = [0.0001, 0.0003, 0.0006, 0.001, 0.0022, 0.006];

/** Seconds until a sound has died by 60 decibels, and how loud the room gives it back. */
export function answerOf(room: Room, band: number): { dies: number; power: number } {
	const [w, l, h] = room.size;
	const all = 2 * (w * l + l * h + w * h);
	const lost =
		w * l * (STUFF[room.floor][band]! + STUFF[room.above][band]!) +
		2 * l * h * STUFF[room.sides][band]! +
		2 * w * h * STUFF[room.ends][band]! +
		room.soft;
	const share = Math.min(lost / all, 0.95);
	const taken = -all * Math.log(1 - share) + 4 * AIR[band]! * w * l * h;
	return { dies: (0.161 * w * l * h) / taken, power: (16 * Math.PI * (1 - share)) / (all * share) };
}

/** Metres over which a room still answers a sound as if it were near. */
export function reachOf(name: RoomName): number {
	const room: Room = ROOMS[name];
	const long = Math.max(room.size[1] * 0.4, 8);
	// Under the open sky most of it is lost upwards before it comes along the street.
	return room.above === 'sky' ? Math.min(long, 22) : long;
}

/**
 * How strongly it answers what sounds beyond it, as metres at which that would be as loud as the
 * walls' answer to a sound inside: half as strong as what arrives, and twice as strong where a roof
 * keeps it in.
 */
export function edgeOf(name: RoomName): number {
	const room: Room = ROOMS[name];
	const open = room.above === 'sky' || room.ends === 'sky';
	return 0.85 * Math.sqrt((open ? 0.5 : 2) / answerOf(room, 2).power);
}
/** All of it together, as the listener's scene carries it. */
export const answering = (room: RoomName) => ({
	...{ room, reach: reachOf(room), edge: edgeOf(room) },
	gives: Math.sqrt(answerOf(ROOMS[room], 2).power)
});

/**
 * How much of a sound this far off reaches the walls, against one that is near: inside the room
 * nearly all of it wherever it sounds, beyond the room only what arrives. The sound thread does
 * the same sum in tools.ts, where nothing can be imported, and checks.ts holds the two together.
 */
export function answerAt(far: number, reach: number, edge: number): number {
	const beyond = (far / (1.5 * reach)) ** 4;
	return (1 / (1 + far / reach) + (beyond * edge) / far) / (1 + beyond);
}

export type Echo = { left: Float32Array; right: Float32Array };

/** The echo in small bites, so that a page may work it out between two pictures. */
export function* growEcho(name: RoomName, rate: number): Generator<void, Echo> {
	const room = ROOMS[name];
	const k = { rate, ...dice() };
	const { filter } = filters(k);
	const answers = BANDS.map((_, i) => answerOf(room, i));
	const lasts = Math.min(Math.max(...answers.map((a) => a.dies)) * 1.05 + 0.08, 7);
	const n = Math.ceil(lasts * rate);
	const echo = { left: new Float32Array(n), right: new Float32Array(n) };
	mirrors(room, rate, echo, k.chance);
	const [w, l, h] = room.size;
	// The mirrored rooms grow so many that they melt; until then the tail is still rising.
	const melt = Math.min(Math.sqrt(w * l * h) / 1000, 0.25);
	for (const [e, ear] of [echo.left, echo.right].entries())
		for (const [b, hz] of BANDS.entries()) {
			const { dies, power } = answers[b]!;
			const last = Math.min(n, Math.ceil(dies * 1.1 * rate));
			const band = filter(hz, 1.35);
			const fall = Math.exp(-6.908 / (dies * rate));
			// White noise fills more than its own octave; the last band also carries what is above.
			let height = Math.sqrt((power * 13.8) / (rate * dies)) * 1.73;
			for (let i = 0; i < last; i++) {
				const x = band.run(k.white(i, 200 + e * 10 + b)).band;
				ear[i]! += x * height * (1 - Math.exp((-3 * i) / (melt * rate)));
				height *= fall;
				if (i % 24000 === 23999) yield;
			}
			yield;
		}
	return echo;
}

/** The first echoes: the room mirrored in each of its walls, and those mirrors mirrored again. */
function mirrors(room: Room, rate: number, echo: Echo, chance: (n: number, s: number) => number) {
	const [w, l, h] = room.size;
	const [me, it] = [
		[w * 0.42, l * 0.5, 1.6],
		[w * 0.55, l * 0.5 + 3, 1]
	] as const;
	const keep = (stuff: Matter) => Math.sqrt(1 - STUFF[stuff][3]);
	const [side, end, floor, above] = [room.sides, room.ends, room.floor, room.above].map((m) =>
		keep(m)
	);
	const first = Math.hypot(it[0] - me[0], it[1] - me[1], it[2] - me[2]);
	const mirrored = (i: number, x: number, size: number) => (i % 2 ? size - x : x) + i * size;
	const MOST = 4;
	for (let i = -MOST; i <= MOST; i++)
		for (let j = -MOST; j <= MOST; j++)
			for (let m = -2; m <= 2; m++) {
				const bounces = Math.abs(i) + Math.abs(j) + Math.abs(m);
				// The ground right under a sound belongs to the sound; it would only colour everything.
				if (!(i || j || m > 0) || bounces > MOST) continue;
				const [dx, dy] = [mirrored(i, it[0], w) - me[0], mirrored(j, it[1], l) - me[1]];
				const dz = mirrored(m, it[2], h) - me[2];
				const far = Math.hypot(dx, dy, dz);
				const ups = m > 0 ? Math.ceil(m / 2) : Math.floor(-m / 2);
				const left =
					side! ** Math.abs(i) *
					end! ** Math.abs(j) *
					above! ** ups *
					floor! ** (Math.abs(m) - ups);
				if (left < 0.02) continue;
				const seed = i * 169 + j * 13 + m;
				// No facade is a mirror: balconies and windows spread what they give back.
				const rough = 0.8 ** bounces * (0.7 + 0.6 * chance(seed, 3));
				const late = ((far - first) / 343) * rate;
				touch(echo, late, (left * rough) / far, dx / far, 0.55 * 0.8 ** bounces, rate);
			}
}

function touch(
	echo: Echo,
	late: number,
	height: number,
	side: number,
	bright: number,
	rate: number
) {
	const around = 0.000255 * rate * (Math.asin(side) + side);
	for (const [ear, way] of [
		[echo.left, -1],
		[echo.right, 1]
	] as const) {
		const from = Math.round(late + Math.max(-around * way, 0));
		const g = height * Math.sqrt(1 + 0.7 * side * way);
		for (let i = 0, y = 1; i < 60 && from + i < ear.length; i++, y *= 1 - bright)
			ear[from + i]! += g * bright * y;
	}
}

export function echoOf(name: RoomName, rate: number): Echo {
	const steps = growEcho(name, rate);
	for (;;) {
		const { done, value } = steps.next();
		if (done) return value;
	}
}
