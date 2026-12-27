// The people on the stands: how many come and where they sit, that nobody floats or sinks, that
// hands meet when they clap and a scarf hangs between them, that the same second always looks the
// same, and what all of it costs.
import { describe, expect, test } from 'bun:test';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { Library } from '../engine/people/library';
import { B, JOINT, moved } from '../engine/people/motion/bones';
import { CLIPS, clip, ON_FEET, poseOf, STRIDE } from '../engine/stadium/crowd/clips';
import { dressed } from '../engine/stadium/crowd/clothes';
import { PER_FAN } from '../engine/stadium/crowd/fan.glsl';
import { freeNear, freePlaces, gather } from '../engine/stadium/crowd/folk';
import { Near } from '../engine/stadium/crowd/near';
import { Table } from '../engine/stadium/crowd/table';
import { FanWardrobe } from '../engine/stadium/crowd/things';
import { Visitor } from '../engine/stadium/crowd/watch';
import { goings, Walkers } from '../engine/stadium/crowd/walkers';
import {
	AWAY,
	chorusAt,
	DOORS,
	fullAt,
	moodAt,
	sinceGoal,
	waveAt
} from '../engine/stadium/crowd/when';
import { END, HALF, SECOND } from '../engine/stadium/match/clock';
import { EVENTS } from '../engine/stadium/match/events';
import { everyPlace, EYES, SEAT, taken } from '../engine/stadium/plan/places';
import { floor } from '../engine/stadium/plan/walk';
import { STANDS } from '../engine/stadium/plan/stands';

const folk = gather();
const fans = folk.list.filter((f) => f.place);
const point = (
	name: string,
	phase: number,
	bone: keyof typeof B,
	p: readonly [number, number, number]
) => moved(poseOf(name, phase)[B[bone]]!, p);
const palms = (name: string, phase: number) =>
	[1, -1].map((side) =>
		point(name, phase, side > 0 ? 'handR' : 'handL', [side * 0.182, 0.79, -0.03])
	) as [Vector3, Vector3];
const PHASES = Array.from({ length: 16 }, (_, i) => i / 16);

describe('who comes', () => {
	test('a derby is sold out: about 15,000, and hardly anybody on other days', () => {
		const there = (full: number) => fans.filter((f) => f.turn < full).length;
		expect(there(fullAt(600))).toBeGreaterThan(14_500);
		expect(there(fullAt(600))).toBeLessThan(15_500);
		expect(there(fullAt(null))).toBeLessThan(30);
	});
	test('they are the ones the plan calls taken, so that seats fold down under them', () => {
		const full = fullAt(600);
		for (const f of fans) if (f.job === 'fan') expect(f.turn < full).toBe(taken(f.place!, full));
	});
	test('light blue is most of them, red has its own blocks, the main stand its neutral ones', () => {
		const share = (side: number) => fans.filter((f) => f.side === side).length / fans.length;
		expect(share(0)).toBeGreaterThan(0.6);
		expect(share(1)).toBeGreaterThan(0.1);
		expect(share(2)).toBeGreaterThan(0.05);
	});
	test('every block keeps places free for a visitor, with somebody beside most of them', () => {
		const full = fullAt(600);
		for (const stand of STANDS)
			for (const block of stand.blocks) {
				const free = freePlaces().filter(
					({ place }) => place.stand === stand.name && place.block === block.name
				);
				expect(free.length).toBeGreaterThan(8);
				for (const { place } of free) expect(taken(place, full)).toBe(false);
			}
		const some = freePlaces()[100]!;
		expect(freeNear(some.x, some.z)?.place).toBe(some.place);
	});
	test('drums and flags are where the songs are', () => {
		expect(folk.list.filter((f) => f.job === 'drum' && f.place?.stand === 'west').length).toBe(3);
		expect(folk.list.filter((f) => f.job === 'flag').length).toBeGreaterThan(8);
	});
});

describe('nothing floats', () => {
	test('everybody stands on the floor of the plan', () => {
		folk.list.forEach((f, i) => {
			if (i % 7 && f.place) return;
			const h = floor(f.x, f.z, f.y + 0.1);
			expect(h).not.toBeNull();
			expect(Math.abs(h! - f.y)).toBeLessThan(0.021);
		});
	});
	test('whoever sits has the hips on the shell and the feet on the floor', () => {
		for (const { name, sits } of CLIPS)
			for (const phase of PHASES) {
				const foot = Math.min(
					...(['footL', 'footR'] as const).map(
						(b) => point(name, phase, b, [JOINT[b][0], 0, -0.03]).y
					)
				);
				expect(Math.abs(foot)).toBeLessThan(name === 'walk' || name === 'carry' ? 0.06 : 0.05);
				if (!sits) continue;
				const seat = point(name, phase, 'hips', [0, 0.86, 0.02]).y;
				expect(Math.abs(seat - SEAT.high)).toBeLessThan(0.05);
			}
	});
	test('sitting ones come first in the list of movements', () => {
		CLIPS.forEach((c, i) => expect(c.sits).toBe(i < ON_FEET));
	});
});

describe('hands do what they should', () => {
	test('palms meet and part when they clap', () => {
		for (const name of ['clap', 'sitClap', 'clapUp']) {
			const gaps = Array.from({ length: 40 }, (_, i) => {
				const [r, l] = palms(name, i / 40);
				return r.distanceTo(l);
			});
			expect(Math.min(...gaps)).toBeLessThan(0.1);
			expect(Math.max(...gaps)).toBeGreaterThan(0.2);
			// They never go through each other.
			for (let i = 0; i < 40; i++) {
				const [r, l] = palms(name, i / 40);
				expect(r.x - l.x).toBeGreaterThan(-0.03);
			}
		}
	});
	test('arms go up over the head at a goal, and a scarf is held above it', () => {
		for (const name of ['clapUp', 'scarf', 'cheer'])
			expect(Math.max(...PHASES.map((p) => palms(name, p)[0].y))).toBeGreaterThan(1.85);
		const [r, l] = palms('scarf', 0.2);
		expect(r.distanceTo(l)).toBeGreaterThan(0.75);
		expect(r.distanceTo(l)).toBeLessThan(1.45);
	});
});

describe('one mind, one clock', () => {
	test('it fills in the hour before, stays full, and empties after the last whistle', () => {
		expect(fullAt(DOORS)).toBeLessThan(0.01);
		expect(fullAt(-1800)).toBeGreaterThan(0.2);
		expect(fullAt(-1800)).toBeLessThan(0.75);
		for (const s of [0, HALF, SECOND, END]) expect(fullAt(s)).toBeGreaterThan(0.9);
		expect(fullAt(HALF + 400)).toBeLessThan(0.75);
		expect(fullAt(AWAY)).toBeLessThan(0.05);
	});
	test('nothing jumps from one tenth of a second to the next', () => {
		for (let s = -200; s < END + 200; s += 17.3) {
			const [a, b] = [moodAt(s), moodAt(s + 0.1)];
			expect(Math.abs(a.applause - b.applause)).toBeLessThan(0.16);
			expect(Math.abs(a.songs[0].swell - b.songs[0].swell)).toBeLessThan(0.2);
			expect(moodAt(s)).toEqual(a);
		}
	});
	test('a wave runs right round the ground, and dies when something happens', () => {
		const seconds = Array.from({ length: END }, (_, s) => s);
		const round = seconds.filter((s) => waveAt(s)[1] > 0.5).map((s) => waveAt(s)[0]);
		expect(round.length).toBeGreaterThan(20);
		for (let k = 0; k < 8; k++)
			expect(round.some((a) => Math.abs(a - (k * Math.PI) / 4 - 0.2) < 0.4)).toBe(true);
		for (const s of seconds)
			if (Math.max(...moodAt(s).heat) > 0.7) expect(waveAt(s)[1]).toBeLessThan(0.01);
	});
	test('only one side rejoices at a goal; scarves go up when the teams walk out', () => {
		const goal = EVENTS.find((e) => e.kind === 'goal')!;
		const [mine, other] =
			goal.side === 'home' ? (['home', 'guest'] as const) : (['guest', 'home'] as const);
		expect(sinceGoal(goal.at + 3, mine)).toBeCloseTo(3);
		expect(sinceGoal(goal.at + 3, other)).toBeGreaterThan(30);
		expect(chorusAt(-60, 0).act).toBe(clip('scarf'));
		expect(chorusAt(-60, 0).share).toBeGreaterThan(0.8);
	});
});

test('whoever takes a free place is noticed: heads turn at once, and back after some seconds', () => {
	const visitor = new Visitor();
	const free = freePlaces()[300]!;
	const eye = new Vector3(free.x, free.y + EYES[free.place.kind], free.z);
	expect(visitor.look(eye, 100)).toBe(0);
	expect(visitor.look(eye, 101)).toBe(1);
	expect(visitor.at).toEqual([free.x, free.y, free.z]);
	expect(visitor.look(eye, 112)).toBe(0);
	eye.y += 1;
	expect(visitor.look(eye, 113)).toBe(0);
	eye.y -= 1;
	visitor.look(eye, 114);
	expect(visitor.look(eye, 115)).toBe(1);
});

describe('those on their way', () => {
	const table = new Table(folk);
	folk.list.forEach((_, i) => (table.rows[i * PER_FAN * 4 + 8] = 1));
	const walkers = new Walkers(table);
	const spots = (second: number) => {
		walkers.update(second, true);
		return walkers.on.map((i) => [...table.rows.slice(i * 24, i * 24 + 4)]);
	};
	test('people come up the stairs before the match, fetch beer in the break and leave after', () => {
		expect(spots(-1500).length).toBeGreaterThan(200);
		expect(spots(HALF + 300).length).toBeGreaterThan(300);
		expect(spots(END + 300).length).toBeGreaterThan(400);
		expect(spots(1000).length).toBeLessThan(13);
		expect(goings(null)).toBeNull();
	});
	test('they walk on the floor, at the pace of somebody on stairs, and always the same', () => {
		for (const second of [-1500, HALF + 300, END + 90]) {
			const a = spots(second);
			const names = () => walkers.on.map((id) => `${id} ${table.wearer[id]}`);
			const who = names();
			const b = spots(second + 0.1);
			const now = new Map(names().map((name, i) => [name, b[i]!]));
			expect(spots(second)).toEqual(a);
			for (const [x, y, z] of a) {
				const h = floor(x!, z!, y! + 0.1);
				expect(h).not.toBeNull();
				expect(Math.abs(h! - y!)).toBeLessThan(0.36);
			}
			// One may arrive in this tenth of a second and another set out: each against himself.
			a.forEach((p, i) => {
				const q = now.get(who[i]!);
				if (!q) return;
				expect(Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!)).toBeLessThan(0.12);
			});
		}
		expect(STRIDE).toBeGreaterThan(1);
	});
});

describe('clothes', () => {
	const worn = (season: 'summer' | 'winter', wet = false) =>
		fans.filter((_, i) => i % 40 === 0).map((f) => dressed(f, season, wet).look);
	test('warm in winter, light in summer, hoods in the rain, never an umbrella', () => {
		const share = (list: ReturnType<typeof worn>, what: RegExp) =>
			list.filter((l) => l.pieces.some((p) => what.test(p))).length / list.length;
		expect(share(worn('winter'), /^(coat|puffer|jacket)/)).toBeGreaterThan(0.95);
		expect(share(worn('winter'), /^scarf-neck/)).toBeGreaterThan(0.4);
		expect(share(worn('summer'), /^(coat|puffer|jacket)/)).toBeLessThan(0.15);
		expect(share(worn('winter', true), /^hair-hood/)).toBeGreaterThan(0.3);
		for (const wet of [true, false]) expect(share(worn('winter', wet), /umbrella/)).toBe(0);
	});
	test('nobody in blue blocks comes in a red jacket, and the other way round', () => {
		for (const f of fans) {
			if (f.side === 2 || f.job !== 'fan') continue;
			const dye = dressed(f, 'spring', false).look.colours[2]!;
			const [r, b] = [dye >> 16, dye & 255];
			if (f.side === 0) expect(r > 80 && r > 1.6 * b && r > 1.45 * ((dye >> 8) & 255)).toBe(false);
			else expect(b > 90 && b > 1.2 * r).toBe(false);
		}
	});
	test('nobody wears more than the table has room for', () => {
		for (const f of folk.list) {
			const { look } = dressed(f, 'winter', false);
			expect(look.pieces.length).toBeLessThanOrEqual(12);
		}
	});
});

describe('what it costs', () => {
	const table = new Table(folk);
	const library = new Library();
	const wardrobe = new FanWardrobe(library);
	for (const _ of table.dress(wardrobe, 'winter', false));
	const near = new Near(table, library, wardrobe.closest(), wardrobe.id('shade'), {});
	const full = fullAt(600);
	const here = (i: number) => folk.list[i]!.turn < full;
	const poles = folk.list.flatMap((f, i) => (f.job === 'flag' ? [i] : []));
	const free = freePlaces().filter((_, i) => i % 23 === 0);
	/** Chunks of 32 triangles that all bodies together may have. */
	const MOST_CHUNKS = { low: 2800, medium: 8000, high: 14_000 };
	for (const quality of ['low', 'medium', 'high'] as const)
		test(`from any free place at ${quality} nobody is missing and the budget holds`, () => {
			for (const f of free)
				for (const turn of [0, 1.2, Math.PI]) {
					const camera = new PerspectiveCamera(62, 16 / 9, 0.1, 900);
					camera.position.set(f.x, f.y + EYES[f.place.kind], f.z);
					camera.rotation.set(-0.15, turn - f.face, 0, 'YXZ');
					camera.updateMatrixWorld();
					const until = near.update(camera, new Matrix4(), quality, here, [], poles);
					expect(near.bodies.lost + near.shadows.lost).toBe(0);
					expect(near.bodies.used).toBeLessThan(MOST_CHUNKS[quality]);
					expect(until).toBeGreaterThan(quality === 'low' ? 3 : quality === 'medium' ? 10 : 17);
				}
		});
	test('someone far off is a chunk for each thing they wear, not more', () => {
		let chunks = 0;
		for (let i = 0; i < 2000; i++)
			for (let k = 0; k < table.countOf(i); k++)
				chunks += library.pieces[table.pieceOf(i, k) + 2]!.chunks;
		expect(chunks / 2000).toBeLessThan(9);
	});
});

test('the table is small: under two megabytes, one line of it a frame', () => {
	const table = new Table(folk);
	expect(table.rows.byteLength).toBeLessThan(2_000_000);
	expect(everyPlace().length).toBeLessThan(table.walkers);
});
