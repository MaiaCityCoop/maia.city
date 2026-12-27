// Holds what lives at the lake to nature: birds of the size they have, necks of one length, feet
// that stand on the ground, nobody on the wrong side of the bank, and the same second always the
// same picture. A lake without birds, or birds that glide, fail here.
import { beforeAll, expect, test } from 'bun:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { airFor } from '../engine/air';
import { collect, firstSince, LIFE, PER_SPLASH } from '../engine/lake/life/air/splashes';
import { ACTS, actNumber } from '../engine/lake/life/birds/acts';
import { framesOf, type Kind } from '../engine/lake/life/birds/kinds';
import { KINDS } from '../engine/lake/life/birds/list';
import { POSES } from '../engine/lake/life/birds/show';
import { BONE, newPose, P, POSED, solve } from '../engine/lake/life/birds/skeleton';
import { LONG, neckLong, onTop, turnedAway } from '../engine/lake/life/check';
import { type Bird, Flocks } from '../engine/lake/life/flocks';
import { atBank, FEEDERS, guests, LANES } from '../engine/lake/life/folk/cast';
import { crouch, JOG, MOVE, run } from '../engine/lake/life/folk/moves';
import { roundOf, smoothRound, waysOf } from '../engine/lake/life/folk/round';
import { Stir } from '../engine/lake/life/stir';
import { known } from '../engine/lake/life/ways/known';
import { trace } from '../engine/lake/life/ways/flock';
import { RESIDENTS, SWALLOWS } from '../engine/lake/life/ways/residents';
import { newComers, newShove, shove } from '../engine/lake/life/ways/shy';
import { LOOP, newHere, type Track, whereIs } from '../engine/lake/life/ways/track';
import { BENCHES, BOX, groundAt, LEVEL, PATHS, toBank } from '../engine/lake/place';
import type { Frame } from '../engine/part';
import { clip, CLIPS } from '../engine/people/motion/clips';
import { B, moved, solve as bonesOf } from '../engine/people/motion/bones';
import { DAY, sunAt } from '../engine/sun';

const ground = known({ toBank, height: groundAt, level: LEVEL }, BOX);
const tracks = new Map<string, Track[]>();
let flocks: Flocks;

beforeAll(() => {
	for (const plan of RESIDENTS) tracks.set(plan.name, trace(plan, ground));
	flocks = new Flocks({ value: null }, KINDS, RESIDENTS, ground, () => 0, SWALLOWS);
}, 60000);

/** A point of the model at rest, moved by one bone of a posed bird. */
const bones = new Float32Array(POSED);
const still = { x: 0, y: 0, z: 0, heading: 0, size: 1 };
function posed(kind: Kind, name: string, second: number): Float32Array {
	const pose = newPose();
	POSES[name]!(pose, kind, second);
	solve(framesOf(kind.shape), pose, still, bones, 0);
	return pose;
}
function at(bone: number, [x, y, z]: readonly [number, number, number]): Vector3 {
	const m = (r: number) => {
		const k = bone * 12 + r * 4;
		return bones[k]! * x + bones[k + 1]! * y + bones[k + 2]! * z + bones[k + 3]!;
	};
	return new Vector3(m(0), m(1), m(2));
}

test('every bird has the length of its kind', () => {
	expect(KINDS.map((k) => k.name).sort()).toEqual(Object.keys(LONG).sort());
	for (const { name, shape } of KINDS) {
		const { trunk, neck, bill, tail } = shape;
		const long =
			trunk[trunk.length - 1]![0] +
			neck.long +
			bill.upper[bill.upper.length - 1]![0] -
			(tail.at[0] - tail.long);
		expect(long, name).toBeGreaterThan(LONG[name]![0] * 0.92);
		expect(long, name).toBeLessThan(LONG[name]![1] * 1.08);
	}
});

test('every triangle looks the way its normals do, or the sun would light it from behind', () => {
	for (const kind of KINDS) expect(turnedAway(kind), kind.name).toBeLessThan(0.01);
});

test('the feathers lie where they were meant to: a goose is white under its tail', () => {
	const [goose, swan] = ['greylag', 'swan'].map((n) => KINDS.findIndex((k) => k.name === n));
	for (const u of [0.04, 0.09, 0.14])
		for (const v of [0.7, 0.85, 0.97])
			expect(onTop(KINDS[goose!]!, goose!, u, v), `${u} ${v}`).toBeGreaterThan(0.75);
	expect(onTop(KINDS[goose!]!, goose!, 0.12, 0.2)).toBeLessThan(0.45);
	for (const v of [0.1, 0.5, 0.9])
		expect(onTop(KINDS[swan!]!, swan!, 0.15, v)).toBeGreaterThan(0.8);
});

test('no act breaks a neck, loses a number or puts a bill into the ground', () => {
	for (const kind of KINDS)
		for (const name of Object.keys(POSES))
			for (let t = 0; t < 6; t += 0.37) {
				posed(kind, name, t);
				const label = `${kind.name} ${name} ${t.toFixed(2)}`;
				expect(bones.every(Number.isFinite), label).toBe(true);
				const { neck, bill } = kind.shape;
				const long = neckLong(kind, at);
				expect(long / neck.long, `${label}: neck`).toBeLessThan(1.12);
				// A head on the back leaves a neck folded under its own feathers.
				expect(long / neck.long, `${label}: neck`).toBeGreaterThan(0.3);
				if (
					name.startsWith('wet-') ||
					['swim', 'fly', 'run', 'land', 'dive', 'dip', 'upend'].includes(name)
				)
					continue;
				const tip = bill.upper[bill.upper.length - 1]!;
				expect(at(BONE.head, [0, tip[1], -tip[0]]).y, `${label}: bill`).toBeGreaterThan(-0.02);
			}
});

test('a bird that swims keeps its belly in the water, whatever its head is about', () => {
	for (const kind of KINDS)
		for (const name of ['go', 'alert', 'preen', 'sleep', 'dip', 'rush', 'peck', 'graze'])
			for (let t = 0; t < 7; t += 0.23) {
				const pose = posed(kind, `wet-${name}`, t);
				expect(Math.abs(pose[P.lift]! - kind.gait.float), `${kind.name} ${name}`).toBeLessThan(
					0.02
				);
				expect(pose[P.footR + 2]!, `${kind.name} ${name}: foot`).toBeLessThan(0);
			}
});

test('a bird that stands or walks has a foot on the ground and does not slide', () => {
	for (const kind of KINDS) {
		const { leg } = kind.shape;
		const toe = framesOf(kind.shape).leg.toeAt;
		const sole = (side: 1 | -1) =>
			at(side > 0 ? BONE.footR : BONE.footL, [toe[0] * side, toe[1], toe[2]]);
		posed(kind, 'stand', 1);
		for (const side of [1, -1] as const)
			expect(Math.abs(sole(side).y), kind.name).toBeLessThan(leg.shank * 0.15 + 0.004);
		if (kind.gait.hop) continue;
		// Over one stride the foot that is down stays where it is in the world.
		const pace = kind.gait.walk;
		let slid = 0;
		let down = 0;
		for (let t = 0; t < kind.gait.stride / pace; t += 0.02) {
			posed(kind, 'walk', t);
			const a = sole(1);
			posed(kind, 'walk', t + 0.01);
			const b = sole(1);
			if (a.y > leg.thick * 0.75 || b.y > leg.thick * 0.75) continue;
			down++;
			slid += Math.abs(b.z - a.z - pace * 0.01);
		}
		expect(down, kind.name).toBeGreaterThan(5);
		expect(slid / down / 0.01, `${kind.name} slides`).toBeLessThan(pace * 0.3);
	}
});

test('flocks close their loop, never jump and stay where they belong', () => {
	const here = newHere();
	for (const plan of RESIDENTS) {
		const flies = plan.stops.some((s) => s.fly);
		for (const track of tracks.get(plan.name)!) {
			const start = { ...whereIs(track, 0, here) };
			const end = { ...whereIs(track, LOOP - 1e-4, here) };
			expect(Math.hypot(start.x - end.x, start.z - end.z), plan.name).toBeLessThan(0.02);
			expect(Math.abs(end.gone - track.round), plan.name).toBeLessThan(0.05);
			let [x, z] = [start.x, start.z];
			for (let t = 0.4; t < LOOP; t += 0.4) {
				whereIs(track, t, here);
				const step = Math.hypot(here.x - x, here.z - z) / 0.4;
				expect(step, `${plan.name} at ${t}`).toBeLessThan(flies ? 22 : 1.8);
				[x, z] = [here.x, here.z];
				if (plan.only === 'land') expect(toBank(x, z), plan.name).toBeGreaterThan(-0.4);
				if (plan.only === 'water' && here.y < LEVEL + 0.2)
					expect(toBank(x, z), `${plan.name} ashore`).toBeLessThan(0.7);
				if (here.y < LEVEL - 0.4) throw new Error(`${plan.name} is under water`);
			}
		}
	}
}, 60000);

test('swallows hunt low over the water at an even pace and never touch land', () => {
	const here = newHere();
	for (const { track } of flocks.birds.slice(-SWALLOWS.length)) {
		let low = 99;
		for (let t = 0; t < LOOP; t += 0.3) {
			whereIs(track, t, here);
			expect(here.speed).toBeGreaterThan(5);
			expect(here.speed).toBeLessThan(12);
			low = Math.min(low, here.y - LEVEL);
			expect(here.y - Math.max(ground.height(here.x, here.z), LEVEL)).toBeGreaterThan(0.1);
		}
		expect(low).toBeLessThan(1);
	}
});

test('the same second shows the same flock', () => {
	const again = trace(RESIDENTS[0]!, ground);
	expect(again[3]!.at).toEqual(tracks.get(RESIDENTS[0]!.name)![3]!.at);
	const [a, b] = [newHere(), newHere()];
	whereIs(again[3]!, 77.3, a);
	whereIs(again[3]!, 77.3 + LOOP * 3, b);
	expect(b.x).toBeCloseTo(a.x, 5);
	expect(b.doing).toBe(a.doing);
});

test('birds keep apart, and find more to do than one thing', () => {
	for (const plan of RESIDENTS) {
		const list = tracks.get(plan.name)!;
		if (list.length < 4) continue;
		const heres = list.map(newHere);
		let [close, all] = [0, 0];
		for (let t = 0; t < LOOP; t += 7) {
			list.forEach((track, i) => whereIs(track, t, heres[i]!));
			for (let i = 1; i < heres.length; i++)
				for (let k = 0; k < i; k++) {
					all++;
					const far = Math.hypot(heres[i]!.x - heres[k]!.x, heres[i]!.z - heres[k]!.z);
					if (far < plan.members[0]!.room * 0.4) close++;
				}
		}
		expect(close / all, plan.name).toBeLessThan(0.02);
		expect(new Set(list.flatMap((t) => [...t.doing])).size, plan.name).toBeGreaterThan(1);
	}
	const seen = new Set([...tracks.values()].flat().flatMap((t) => [...t.doing]));
	for (const act of ACTS) if (act !== 'hiss') expect(seen.has(actNumber(act)), act).toBe(true);
});

test('no bird of a flock ever lies inside another', () => {
	for (const plan of RESIDENTS) {
		const list = tracks.get(plan.name)!;
		const heres = list.map(newHere);
		for (let t = 0; t < LOOP; t += 3) {
			list.forEach((track, i) => whereIs(track, t, heres[i]!));
			for (let i = 1; i < heres.length; i++)
				for (let k = 0; k < i; k++) {
					const [a, b] = [heres[i]!, heres[k]!];
					if (a.doing >= actNumber('run') || b.doing >= actNumber('run')) continue;
					const room = Math.min(plan.members[i]!.room, plan.members[k]!.room);
					const far = Math.hypot(a.x - b.x, a.z - b.z);
					expect(far / room, `${plan.name} ${k} and ${i} at ${t}`).toBeGreaterThan(0.42);
				}
		}
	}
});

test('cygnets follow their mother in a line, and every flock that swims shows a wake', () => {
	const swans = RESIDENTS.find((r) => r.name === 'swans')!;
	const young = swans.members.map((m, i) => (m.young ? i : -1)).filter((i) => i >= 0);
	expect(young.length).toBeGreaterThan(3);
	const heres = tracks.get('swans')!.map(newHere);
	let far = 0;
	for (let t = 0; t < LOOP; t += 5) {
		tracks.get('swans')!.forEach((track, i) => whereIs(track, t, heres[i]!));
		for (const i of young)
			far = Math.max(far, Math.hypot(heres[i]!.x - heres[0]!.x, heres[i]!.z - heres[0]!.z));
	}
	expect(far).toBeLessThan(14);
	const stir = new Stir();
	const bird = { size: 1, kind: 1, leads: false } as Bird;
	const here = { ...newHere(), speed: 0.4 };
	stir.gather({ camera: new PerspectiveCamera(), above: 99, dt: 0 } as unknown as Frame);
	for (let i = 0; i < 12; i++) stir.swims(i, 0, here, 0, 10 + i * 0.3, bird);
	stir.swims(77, 0, here, 0, 26, { ...bird, kind: 4, leads: true });
	expect(stir.shown().some((w) => w.x === 77)).toBe(true);
	stir.dispose();
});

test('they make way for a boat, are offended, and come back', () => {
	const ride = () => {
		const s = newShove();
		const comers = newComers();
		const boat = comers[0]!;
		let least = 99;
		for (let i = 0; i < 60 * 60; i++) {
			const t = i / 60;
			Object.assign(boat, { x: -20 + t * 1.6, z: 0.3, reach: t < 30 ? 2.6 : 0, speed: 1.6 });
			shove(s, 0, 0, 1 / 60, 1.2, comers, 0.4);
			if (boat.reach) least = Math.min(least, Math.hypot(s.x - boat.x, s.z - boat.z));
			if (i === 60 * 12) expect(s.upset).toBeGreaterThan(0.3);
		}
		return { s, least };
	};
	const [a, b] = [ride(), ride()];
	expect(a.least).toBeGreaterThan(1.3);
	expect(Math.hypot(a.s.x, a.s.z)).toBeLessThan(0.4);
	expect(a.s.upset).toBe(0);
	expect(b.s).toEqual(a.s);
});

test('water jumps where something fell in, in order of time', () => {
	const list = collect(flocks.birds, LEVEL, { count: 40, at: (a, b) => [1450 + a, -2450 + b] });
	expect(list.count).toBeGreaterThan(200);
	for (let i = 1; i < list.count; i++)
		expect(list.at[i * PER_SPLASH]!).toBeGreaterThanOrEqual(list.at[(i - 1) * PER_SPLASH]!);
	const i = firstSince(list, 100);
	expect(list.at[i * PER_SPLASH]!).toBeGreaterThanOrEqual(100 - LIFE);
	expect(list.at[(i - 1) * PER_SPLASH]!).toBeLessThan(100 - LIFE);
});

const round = smoothRound(
	// biome-ignore format: the corners
	roundOf(PATHS, [[1391, -2473], [1516, -2142], [1563, -2093], [1683, -2446], [1686, -2609], [1654, -2728], [1554, -2714]]),
	0.8
);

test('the way round the lake is closed and as long as people say', () => {
	const ways = waysOf(round, LANES, groundAt);
	const long = ways.loops[0]!.count * ways.loops[0]!.step;
	// Walkers' guides give two kilometres and less for a round of the lake; the map gives this.
	expect(long).toBeGreaterThan(1300);
	expect(long).toBeLessThan(2000);
	for (let i = 0; i < round.length; i++) {
		const [a, b] = [round[i]!, round[(i + 1) % round.length]!];
		expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1.2);
	}
});

test('people of the edge stand on land and look at the water', () => {
	const all = guests({ toBank, benches: BENCHES }, waysOf(round, LANES, groundAt).loops);
	expect(all.length).toBeGreaterThan(70);
	const edge = all.filter((g) => g.person.doing === MOVE.feed || g.person.doing === MOVE.crouch);
	expect(edge.length).toBeGreaterThan(4);
	for (const { person: p } of edge) {
		expect(toBank(p.x, p.z)).toBeGreaterThan(0.1);
		expect(toBank(p.x + Math.sin(p.heading) * 2.5, p.z - Math.cos(p.heading) * 2.5)).toBeLessThan(
			0
		);
	}
	const spot = atBank({ toBank, benches: [] }, 1412, -2474, 1);
	expect(toBank(spot.x, spot.z)).toBeCloseTo(1, 1);
});

test('whoever throws bread has ducks before them', () => {
	const here = newHere();
	for (const [x, z] of FEEDERS) {
		const spot = atBank({ toBank, benches: [] }, x, z, 0.75);
		let [fed, all] = [0, 0];
		for (let t = 0; t < LOOP; t += 10) {
			let near = 0;
			for (const { track } of flocks.birds) {
				whereIs(track, t, here);
				if (Math.hypot(here.x - spot.x, here.z - spot.z) < 6) near++;
			}
			all++;
			if (near >= 4) fed++;
		}
		expect(fed / all, `at ${x}, ${z}`).toBeGreaterThan(0.5);
	}
});

test('a jogger lands on the ground and pushes it back', () => {
	expect(CLIPS[clip(MOVE.run)]!.round).toBe(JOG.stride);
	const ball = (phase: number) => moved(bonesOf(run(phase))[B.footL]!, [-0.09, 0, -0.1]);
	for (let p = 0; p < 1; p += 0.05)
		for (const foot of ['footL', 'footR'] as const) {
			const x = foot === 'footL' ? -0.09 : 0.09;
			expect(moved(bonesOf(run(p))[B[foot]]!, [x, 0, -0.147]).y).toBeGreaterThan(-0.005);
		}
	const back = (ball(0.27).z - ball(0.08).z) / 0.19 / JOG.stride;
	expect(back).toBeGreaterThan(0.75);
	expect(back).toBeLessThan(1.25);
	expect(moved(bonesOf(crouch(0))[B.hips]!, [0, 0.95, 0]).y).toBeLessThan(0.5);
});

test('a look over the lake stays within its share of triangles', () => {
	const camera = new PerspectiveCamera(52, 16 / 9, 0.3, 9000);
	camera.position.set(1409, LEVEL + 2.3, -2449);
	camera.lookAt(1590, LEVEL + 2, -2545);
	camera.updateMatrixWorld();
	const air = airFor('summer', 'clear', 20, sunAt(DAY.summer, 20));
	const frame = {
		...{ dt: 1 / 60, time: 5, camera, look: new Vector3(1590, LEVEL, -2545), above: 1.65 },
		...{ sun: sunAt(DAY.summer, 20), air, quality: 'high' }
	} as unknown as Frame;
	const comers = newComers();
	let most = 0;
	for (let t = 0; t < LOOP; t += 3) {
		frame.time = t;
		flocks.update(frame, comers);
		most = Math.max(most, (flocks.aviary.drawn.used + flocks.aviary.shadows.used) * 32);
		expect(flocks.aviary.drawn.lost + flocks.aviary.shadows.lost).toBe(0);
	}
	expect(flocks.seen.shown).toBeGreaterThan(20);
	expect(most).toBeGreaterThan(5000);
	expect(most).toBeLessThan(160000);
	const start = performance.now();
	for (let i = 0; i < 200; i++) flocks.update(frame, comers);
	const ms = (performance.now() - start) / 200;
	console.log(`birds: ${most} triangles at most, ${ms.toFixed(2)} ms a frame`);
});
