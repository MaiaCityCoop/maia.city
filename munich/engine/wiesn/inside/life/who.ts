// Who is in a hall and what they look like: one row per person in the shape the city's shaders
// read, in the city's metres. Guests come table by table, before them all who walk or work.
import type { Matrix4 } from 'three';
import { packed, PLAIN } from '../../../people/build';
import { type Person, SCENES, someone } from '../../../people/crowd';
import { PEOPLE_ROW, PER_PERSON } from '../../../people/people-glsl';
import { pictureNumber } from '../../../people/pictures';
import { chance } from '../../../people/random';
import type { Look } from '../../../people/wardrobe';
import { festive, TRACHT } from '../../crowd/looks';
import { type Hall, isChild, type Place, placesOf } from '../plan';
import { TABLE } from '../measure';
import { luck } from '../tables';
import { bandLook, playerOf } from './band/players';
import { clip } from './clips';
import { MEET } from './keys';
import { MUG } from './mug';
import { cityOf, type Rounds, roundsFor } from './rounds';
import { BEDTIME, type Guest } from './when';

export type Soul = {
	/** City metres and heading; y is what the feet stand on. */
	x: number;
	y: number;
	z: number;
	heading: number;
	/** There while the hall is fuller than this; those who work have -1. */
	rank: number;
	seed: number;
	does: Place['does'] | 'walk';
	/** Of those with a table. */
	guest?: Guest;
	/** The one movement of those without, and what they do before the hall gets merry. */
	clip: number;
	early?: number;
	look: Look;
	/** Middle of the glass where the table's meet, in one's own frame, and the turn towards it. */
	meet: readonly [number, number, number];
	/** Which way along the table is to one's right. */
	right: number;
	/** Of a walker: where in the ways its round begins. */
	round?: Rounds['walkers'][number];
	child: boolean;
	/** The hour from which, or until which, they are there: children go, others take their seats. */
	from?: number;
	until?: number;
};
/** Whether somebody is there. `full` is fullAt(hour). */
export const isHere = (s: Soul, full: number, hour: number): boolean =>
	s.rank < full && (s.from ?? 0) <= hour && hour < (s.until ?? 25);

/** More come in dirndl and leather breeches than outside: two in three. */
function seedFor(seed: number): number {
	for (let i = 0; i < 4; i++) {
		const s = seed + i * 7919;
		if (chance(s, 90) <= TRACHT || luck(seed, i, 61) > 0.62) return s;
	}
	return seed;
}
const LIGHT = pictureNumber('sitLight');

/** Seats whose glasses meet in one point: twos and twos across the table, a middle one alone. */
export function meeting(per: number, seat: number): { with: number; twos: boolean } {
	if (per === 5 && seat === 2) return { with: seat, twos: false };
	const pair = per === 5 && seat > 2 ? seat - 3 : seat % 2;
	return { with: pair ? seat - 1 : seat + 1, twos: true };
}
/** To one's right, looking where `face` says, in the hall's x and z. */
export const rightOf = (face: number): [number, number] => [-Math.cos(face), Math.sin(face)];

function meetOf(p: Place, per: number, right: number): Soul['meet'] {
	const { with: other, twos } = meeting(per, p.seat);
	if (!twos) return [0, MEET.z, 0];
	const side = ((other - p.seat) / 2) * (TABLE.long / per) * right;
	const x = side - Math.sign(side) * (MUG.r + 0.0015);
	return [x, MEET.z, Math.atan2(x, -MEET.z)];
}

const WORKS: Partial<Record<Place['does'], string>> = {
	...{ draw: 'draw', cook: 'cook', steward: 'guard', queue: 'chat', stand: 'jig' }
};
const BLACK = 0x1b1b1e;
const WHITE = 0xe9e6dc;
/** Waitresses in black with a white apron, waiters and those at the taps in a white shirt. */
function crewLook(seed: number, does: Soul['does']): Look {
	let s = seed;
	while (chance(s, 90) > TRACHT || chance(s, 95) < 0.3) s += 104729;
	const look = festive(someone(s, { seated: true, doing: 'dine', place: 'table' }), 'autumn');
	const c = look.colours;
	const [skin, hair] = [c[0]!, c[1]!];
	if (does === 'steward')
		look.colours = [skin, hair, 0x2b3a2e, 0x24262a, 0x141414, WHITE, 0x55524a, 0x2b3a2e];
	else if (look.woman) look.colours = [skin, hair, BLACK, BLACK, 0x141414, 0xefece2, BLACK, WHITE];
	else look.colours = [skin, hair, WHITE, 0x30261c, 0x141414, WHITE, 0xb9b4a4, 0x3a4a34];
	if (!look.woman && does === 'steward')
		look.pieces = [
			'jacket',
			'trousers',
			'long',
			...look.pieces.filter((n) => /^(head|hair)/.test(n))
		];
	return look;
}
const guestLook = (seed: number, child: boolean): Look => {
	const kind: Person['kind'] = child ? 'child' : 'adult';
	const p = someone(seed, { kind, seated: true, doing: 'dine', place: 'table' });
	const look = festive(p, 'autumn');
	// So many on one bench: nobody is a giant there.
	if (!child) look.scale = 1 + (look.scale - 1) * 0.72;
	// One in twelve has been given a gingerbread heart.
	const open = !look.pieces.some((n) => /^(coat|puffer|jacket|head-?scarf)/.test(n));
	const [, hair = 0xffffff] = look.colours;
	const dark = ((hair >> 16) & 255) < 110;
	if (!child && open && luck(seed, 64) < 0.085)
		if (look.pieces.includes('breeches')) look.pieces.push('heart-leather');
		else if (dark) look.pieces.push('heart-hair');
	return look;
};

type Who = Omit<Soul, 'x' | 'y' | 'z' | 'heading'>;
/** The band, the crew at taps and hatches, stewards, and guests without a table. */
function onFeet(h: Hall, p: Place): Omit<Who, 'meet' | 'right' | 'child'> {
	const { does, seed, rank } = p;
	const own = { seed, does };
	if (does === 'play') {
		const player = playerOf(h, p);
		const look = bandLook(seed, player);
		return { ...own, rank: -1, clip: clip(player), look, from: 11.4, until: 22.9 };
	}
	const move = clip(WORKS[does]!);
	if (does === 'queue' || does === 'stand') {
		// By the band one dances from the afternoon on; every fourth looks for a friend.
		const seeks = luck(seed, 63) < 0.25;
		const early = clip(seeks ? 'search' : 'chat');
		const late = seeks ? early : move;
		return { ...own, rank, clip: late, early, look: guestLook(seedFor(seed), false) };
	}
	return { ...own, rank: -1, clip: move, look: crewLook(seed, does), from: 9, until: 23.8 };
}
function onBench(h: Hall, p: Place, child: boolean): Who {
	const t = h.tables[p.table]!;
	const [rx, rz] = rightOf(p.face);
	const right = Math.round(t.along ? rz : rx);
	const { seat, bench, table, rank, seed } = p;
	const guest: Guest = { hall: h.n, table, seat, bench, per: t.per, seed, child };
	const look = guestLook(child ? seed : seedFor(seed), child);
	const meet = meetOf(p, t.per, right);
	return { rank, seed, does: 'sit', guest, child, clip: clip('listen'), look, right, meet };
}

/** Everybody of a hall, some at a time. */
export function* soulsOf(
	h: Hall,
	place: Matrix4
): Generator<void, { souls: Soul[]; ways: Rounds }> {
	const e = place.elements;
	const [land, turn] = [e[13]!, Math.atan2(e[8]!, e[10]!)];
	const ways = roundsFor(h, place);
	const souls: Soul[] = [];
	const plain = { meet: [0, MEET.z, 0], right: 1, child: false } as const;
	yield;
	for (const [i, round] of ways.walkers.entries()) {
		if (i % 16 === 15) yield;
		const seed = 9_100_000 + h.n * 4096 + i;
		const guest = round.clip === 'stroll';
		const look = guest ? guestLook(seedFor(seed), false) : crewLook(seed, 'walk');
		if (round.clip === 'tray') {
			look.pieces.push('chickens');
			look.colours[6] = 0x9c5a24;
		}
		souls.push({
			...{ x: 0, y: land, z: 0, heading: 0, rank: round.rank, seed, does: 'walk' },
			...{ clip: clip(round.clip), look, round, ...plain, from: 9, until: 23.8 }
		});
	}
	yield;
	const places = placesOf(h);
	const order = [
		...places.filter((p) => p.does !== 'sit'),
		...places.filter((p) => p.does === 'sit')
	];
	for (const [i, p] of order.entries()) {
		if (p.free) continue;
		const [x, z] = cityOf(place, p.x, p.z);
		// `face` turns from +z to +x, a heading from -z to +x.
		const at = { x, y: land + p.y, z, heading: Math.PI - p.face - turn };
		if (p.does !== 'sit') souls.push({ ...at, ...plain, ...onFeet(h, p) });
		else if (isChild(p, 12)) {
			souls.push({ ...at, ...onBench(h, p, true), until: BEDTIME });
			souls.push({ ...at, ...onBench(h, p, false), from: BEDTIME + 0.3 });
		} else souls.push({ ...at, ...onBench(h, p, false) });
		if (i % 60 === 59) yield;
	}
	return { souls, ways };
}

/** The four small pictures somebody can be: breeches or dirndl, trousers or a skirt. */
export function pictureKind({ pieces, woman }: Look): number {
	if (pieces.includes('dirndl')) return 1;
	if (pieces.includes('breeches')) return 0;
	return woman ? 3 : 2;
}
const WIDE = PEOPLE_ROW * PER_PERSON;
/** The rows the shaders read; person.glsl.ts says what stands where. */
export function rowsOf(souls: readonly Soul[]): { data: Float32Array; wide: number; high: number } {
	const high = Math.max(Math.ceil(souls.length / PEOPLE_ROW), 1);
	const data = new Float32Array(WIDE * high * 4);
	const scene = SCENES.indexOf('table');
	souls.forEach((s, i) => {
		const at = (Math.floor(i / PEOPLE_ROW) * WIDE + (i % PEOPLE_ROW) * PER_PERSON) * 4;
		const { look, round } = s;
		if (round) {
			data.set([round.start, round.count, round.step, round.offset], at);
			data.set([round.pace, round.side, s.clip, 0], at + 4);
		} else {
			data.set([s.x, s.y, s.z, s.heading], at);
			// Minus one keeps a face sober: children, and whoever works here.
			const sober = s.child || !(s.guest || s.early !== undefined);
			data.set([sober ? -1 : 0, s.meet[0], s.meet[1] - MEET.z, s.meet[2]], at + 4);
		}
		const table = s.guest ? luck(s.guest.table, s.guest.hall, 62) * 0.98 : 0.5;
		data.set([look.scale, pictureKind(look), scene, s.right * (1 + table)], at + 8);
		data.set(look.colours.slice(0, 8), at + 12);
		const build = packed(look.girth, look.build ?? PLAIN);
		data.set([chance(s.seed, 30), build, look.head, LIGHT], at + 20);
	});
	return { data, wide: WIDE, high };
}
