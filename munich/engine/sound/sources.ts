// The list of what sounds, from the city's own places to the listener's frame. Whoever makes a
// noise says what, where and how fast; only the loudest are told on, the rest joins the hum.
import { answerAt } from './echo';
import type { Told } from './mixer';
import { GROUNDS, type Heard, KINDS, ROWS } from './rows';
import { AT, HELD, type Scene, STRUCK, WIDE } from './scene';
import { dice } from './tools';
import type { Toll } from './voices/bells';
import { claps } from './voices/thunder';

/** Something that sounds: metres east, up and south in the city, and four numbers of its kind. */
export type Source = {
	kind: Heard;
	/** Its own number among its kind, always the same, below a million. */
	id: number;
	x: number;
	y: number;
	z: number;
	a?: number;
	b?: number;
	c?: number;
	d?: number;
	e?: number;
	f?: number;
	/** 1 behind walls. */
	behind?: number;
	louder?: number;
	/** Decibels it is under its loudest by now, so that ears heed what they hear and no more. */
	faint?: number;
};

const LASTS: ReadonlySet<Heard> = new Set([
	...(['case', 'tram', 'car', 'bus', 'bike', 'train'] as const),
	...(['fall', 'fountain', 'murmur', 'thunder', 'bell'] as const)
]);
const lg = Math.log10;
/**
 * Decibels a source has over its row at this speed or number, and with its third number: the ground
 * a case rolls on, or how wet a road is, where tyres hiss the more the faster they roll. The
 * generators do the same sum, and the gate compares.
 */
export function overOf(kind: Heard, a: number, c = 0): number {
	const v = Math.max(a, 0.05);
	if (kind === 'case') return 25 * lg(v / 1.3) + ROWS.ground[GROUNDS[c] ?? 'stone'].roll;
	const hiss = 10 * lg(1 + (kind === 'bike' ? 1.3 : 0.28) * v * c * c);
	if (kind === 'car') return Math.max(34 * lg(v / 8.3), -20) + hiss;
	if (kind === 'bus') return Math.max(28 * lg(v / 8.3), -14) + hiss;
	if (kind === 'tram') return Math.max(27 * lg(v / 8.3), -24);
	if (kind === 'train') return Math.max(27 * lg(v / 15), -26);
	if (kind === 'bike') return 22 * lg(v / 5) + hiss;
	if (kind === 'murmur') return 10 * lg(v / 10);
	return 0;
}

const pow = (db: number) => 10 ** (db / 10);
/**
 * Decibels a sound loses besides its distance: behind a house, over fresh snow, and its high part to
 * the air. The sound thread does the same with filters, see `hear` in tools.ts.
 */
export function lostOn(far: number, behind: number, snow: number): number {
	let cut = 19000 / (1 + far / 85) / (1 + (snow * far) / 30);
	cut *= (900 / Math.max(cut, 900)) ** behind;
	return 9 * behind + 6 * snow * Math.min(far / 40, 1) + 10 * lg(1 + (2000 / cut) ** 2);
}

/** Decibels of what sounds all around: rain, wind, leaves and the far town, through a door if there is one. */
export function aroundOf({ rain, cloth, wind, leaves, hum, open, above }: Scene): number {
	const drops = rain > 0.004 ? 48.3 + 16.2 * rain + 10.4 * lg(rain) : 0;
	const shut = 1 - open;
	const walls = 20 * shut + 17 * shut ** 3;
	// Over the roofs nothing shelters the ears, see `blow` in voices/wind.ts.
	const high = 1 + 0.9 * Math.min(Math.max(above - 8, 0) / 60, 1);
	const blows =
		pow(57 * lg(wind * high + 0.1) - 4.2) + leaves ** 2 * pow(40 * lg(wind + 0.1) + 19.2);
	const outside = pow(drops) + blows + pow(hum + 2);
	// Drops on an umbrella fall right over the ears.
	return 10 * lg(outside * pow(-walls) + cloth * pow(drops + 6.4) + 1e-9);
}
/**
 * How the ears turn up what is quiet and down what is loud, in decibels: a night of 40 is lifted by
 * thirteen against a day of 60, so that an empty church is still heard on a phone; beyond a busy
 * street they give way nearly all of it, or a loudspeaker would have to.
 */
export function earFor(db: number): number {
	const heard = Math.min(Math.max(db, 24), 105);
	return 9 + (60 - Math.min(heard, 62)) * 0.65 - Math.max(heard - 62, 0) * 0.95;
}

/** Seconds after which ears have got used to most of a change, to louder and to quieter. */
const USED = [1.3, 3.2] as const;
/** How far the ears have got after `dt` seconds. */
export function settle(now: number, goal: number, dt: number): number {
	// From a crash or a bell close by they duck within a fifth of a second; its first blow gets by.
	const ducks = 1 + Math.min(Math.max(now - goal - 3, 0) / 1.2, 5.5);
	return now + (goal - now) * (1 - Math.exp((-dt * ducks) / USED[goal < now ? 0 : 1]));
}

const { clapsAt } = claps({ rate: 0, ...dice() });
/**
 * Decibels a thunder is under its row when its first clap reached the ears `age` seconds ago: nobody
 * knows of it before; then it cracks and rolls as the generator lets it.
 */
export function rolled({ id, b: km = 1 }: Source, age: number): number {
	if (age < 0) return 99;
	const far = Math.max(km, 0.3);
	const [low, high] = clapsAt(id, far, age);
	// What an A-weighted meter makes of both parts, measured one metre away.
	return Math.min(-10 * lg((0.4 + 1.5 / far) * low ** 2 + 2 * high ** 2 + 1e-9), 90);
}
/** Seconds since a thunder reached the ears; it says when it was made, metres away. */
const ageOf = ({ a = 0 }: Source, far: number) => a - far / 343;

/** What is this many decibels under all the rest together needs no voice: nobody could hear it. */
const MASKED = 33;
type Row = { strength: number; far: number; from: Source; lasts: boolean; faint: number };

/** Collects a moment's sources and packs them for the mixer. */
export class Teller {
	private readonly rows: Row[] = [];
	private used = 0;
	private readonly held = new Float32Array(HELD * WIDE);
	private readonly struck = new Float32Array(STRUCK * WIDE);
	/** Decibels at the listener, all together, the walls' answers with them. */
	heard = 0;
	/** Sound power of what was left out, as decibels at the listener. */
	rest = 0;
	tolls: Toll[] = [];

	begin(): void {
		this.used = 0;
		this.tolls = [];
	}

	/** Takes note of a source if it can be heard at all from here. */
	say(source: Source, { x, z, above, reach, edge, gives, snow }: Scene, ground = 0): void {
		const far = Math.hypot(source.x - x, source.y - ground - above, source.z - z);
		const { kind, behind = 0 } = source;
		const level = ROWS.level[kind] + (source.louder ?? 0) + overOf(kind, source.a ?? 1, source.c);
		const strength = level - 20 * lg(Math.max(far, 0.5)) - lostOn(far, behind, snow);
		if (strength < 14) return;
		const row = (this.rows[this.used++] ??= {
			strength: 0,
			far,
			from: source,
			lasts: false,
			faint: 0
		});
		row.strength = strength;
		row.far = far;
		row.from = source;
		row.lasts = LASTS.has(kind);
		// Among walls more comes from them than straight from afar.
		const walls = (1 - 0.6 * snow) * answerAt(far, reach, edge) * gives * far;
		row.faint = source.faint ?? (kind === 'thunder' ? rolled(source, ageOf(source, far)) : 0);
		row.faint -= 10 * lg(1 + walls ** 2);
	}

	/**
	 * How loud the ears would have it by now, had they been here for a while: a clap of thunder a few
	 * seconds ago still weighs on whoever heard it, also when the film only now cuts to them.
	 */
	usedTo(): number {
		const claps = this.rows.slice(0, this.used).filter(({ from }) => from.kind === 'thunder');
		const heardOf = (ago: number) =>
			claps.reduce((sum, { from: source, far, strength, faint }) => {
				const age = ageOf(source, far);
				return sum + pow(strength - faint + rolled(source, age) - rolled(source, age - ago));
			}, 0);
		const calm = Math.max(pow(this.heard) - heardOf(0), 1);
		let ear = earFor(10 * lg(calm));
		if (claps.length)
			for (let ago = 9; ago >= 0; ago -= 0.1)
				ear = settle(ear, earFor(10 * lg(calm + heardOf(ago))), 0.1);
		return ear;
	}

	/**
	 * The word for the mixer. `ground` is the height of the street the listener stands on; `hide`
	 * says how much stands in the way of a source, and is only asked about the loudest.
	 */
	word(scene: Scene, ground = 0, hide?: (source: Source) => number): Told {
		const louder = (p: Row, q: Row) => q.strength - p.strength;
		const list = this.rows.slice(0, this.used).sort(louder);
		if (hide) {
			for (const row of list.slice(0, HELD * 3)) {
				const { from, far } = row;
				const before = from.behind ?? 0;
				from.behind = Math.max(before, hide(from));
				if (from.behind === before) continue;
				row.strength += lostOn(far, before, scene.snow) - lostOn(far, from.behind, scene.snow);
			}
			list.sort(louder);
		}
		const { held, struck } = scene.fine;
		const around = pow(aroundOf(scene));
		this.heard = 10 * lg(list.reduce((sum, row) => sum + pow(row.strength - row.faint), around));
		let [holds, strikes, rest] = [0, 0, 0];
		for (const { strength, from, lasts } of list) {
			if (strength > this.heard - MASKED && (lasts ? holds < held : strikes < struck)) {
				if (lasts) pack(this.held, holds++, from, scene, ground);
				else pack(this.struck, strikes++, from, scene, ground);
			} else if (lasts) rest += pow(strength);
		}
		this.rest = rest;
		scene.ear = earFor(this.heard);
		// What found no voice of its own is not silent, it is far traffic.
		if (rest > 0) scene.hum = 10 * lg(pow(scene.hum) + rest);
		return { scene, held: this.held, holds, struck: this.struck, strikes, tolls: this.tolls };
	}
}

function pack(out: Float32Array, i: number, s: Source, scene: Scene, ground: number): void {
	const o = i * WIDE;
	const [dx, dz] = [s.x - scene.x, s.z - scene.z];
	const [sin, cos] = [Math.sin(scene.yaw), Math.cos(scene.yaw)];
	out[o + AT.id] = s.id;
	out[o + AT.kind] = KINDS.indexOf(s.kind);
	out[o + AT.right] = dx * cos + dz * sin;
	out[o + AT.up] = s.y - ground - scene.above;
	out[o + AT.ahead] = dx * sin - dz * cos;
	out[o + AT.behind] = s.behind ?? 0;
	out[o + AT.a] = s.a ?? 0;
	out[o + AT.b] = s.b ?? 0;
	out[o + AT.c] = s.c ?? 0;
	out[o + AT.d] = s.d ?? 0;
	out[o + AT.louder] = s.louder ?? 0;
	out[o + AT.e] = s.e ?? 0;
	out[o + AT.f] = s.f ?? 0;
}
