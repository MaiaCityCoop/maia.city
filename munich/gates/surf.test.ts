// The people at the wave without a picture: the same second shows the same people, nobody floats or
// sinks, bodies stay in one piece, boards lie on the water; and the ride one can do oneself.
import { afterEach, expect, test } from 'bun:test';
import { Mesh, PerspectiveCamera, Triangle, Vector3 } from 'three';
import type { Season } from '../film/types';
import { BRIDGE, bridgeZ, crestAt, eastAt, landAt } from '../engine/eisbach/plan';
import { surfaceAt, WAVE, westAt, ZERO } from '../engine/eisbach/plan';
import { type Cam, newCam, newWish, type Wish } from '../engine/move/wish';
import { PAINT } from '../engine/play/surf/body/paint';
import { JOINT, newBones, B, FLOATS, solve } from '../engine/play/surf/body/skeleton';
import { grow } from '../engine/play/surf/body/wear';
import { LEAN, OUT, RIDE, SIT, WAIT } from '../engine/play/surf/poses';
import { calm } from '../engine/play/surf/ride/hands';
import { newRiding, ridingAt } from '../engine/play/surf/ride/path';
import type { Board } from '../engine/play/surf/ride/physics';
import { CARRIED, START, Surfing } from '../engine/play/surf/ride/surfing';
import { Surfer } from '../engine/play/surf/ride/walker';
import { RIDERS, standing, SURFERS } from '../engine/play/surf/scene/cast';
import { People } from '../engine/play/surf/scene/people';
import { Round } from '../engine/play/surf/scene/round';
import { comes } from '../engine/play/surf/scene/watch';
import { WATCHERS_BY } from '../engine/play/surf/scene/watchers';
import { beginOf, type Crowd, crowdOf, JUMP } from '../engine/play/surf/scene/when';
import { lastsOf, onTime, putOff, riderNow } from '../engine/play/surf/scene/when';

afterEach(onTime);
const SUMMER = crowdOf('summer', 'clear', 15);

/** Writes down who is shown where instead of drawing them. */
class Ledger {
	readonly rows = new Map<number, { bones: Float64Array; stage: Float64Array }>();
	show(row: number, model: number): void {
		if (model < 0) this.rows.delete(row);
	}
	pose(row: number, bones: Float64Array, stage: Float64Array): void {
		this.rows.set(row, { bones: bones.slice(), stage: stage.slice() });
	}
	set(): void {}
}
const RIDING = [20, 21, 22];
function at(time: number, crowd: Crowd) {
	const ledger = new Ledger();
	const rows = { stand: SURFERS.map((_, i) => i), ride: RIDING };
	const round = new Round(ledger as never, rows, () => 0);
	round.update({ air: { season: 'summer' } } as never, time, crowd, () => {});
	return { shown: ledger.rows, now: round.now };
}
type Shown = { bones: Float64Array; stage: Float64Array };
/** A joint in the city, or another place that a bone carries. */
function joint({ bones, stage }: Shown, bone: number, dy = 0): [number, number, number] {
	const o = bone * FLOATS;
	const p = [0, 1, 2].map((r) => bones[o + 9 + r]! + bones[o + 3 + r]! * dy);
	return [0, 1, 2].map(
		(r) => stage[r]! * p[0]! + stage[3 + r]! * p[1]! + stage[6 + r]! * p[2]! + stage[9 + r]!
	) as [number, number, number];
}
const far = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

test('the same second shows the same people, whatever was shown before', () => {
	const once = at(100.25, SUMMER).shown;
	at(37, SUMMER);
	const again = at(100.25, SUMMER).shown;
	expect([...again.keys()]).toEqual([...once.keys()]);
	for (const [row, { bones, stage }] of once) {
		expect(again.get(row)!.bones).toEqual(bones);
		expect(again.get(row)!.stage).toEqual(stage);
	}
});

test('a summer afternoon is full, January has three, four in the morning nobody', () => {
	const watch = (c: Crowd) => WATCHERS_BY.filter((w) => comes(w, c)).length;
	expect(Math.min(SUMMER.west + SUMMER.east, watch(SUMMER))).toBeGreaterThanOrEqual(10);
	const january = crowdOf('winter', 'clear', 13);
	expect(watch(january)).toBe(3);
	expect(january.west + january.east).toBeGreaterThanOrEqual(5);
	for (const season of ['winter', 'spring', 'summer', 'autumn'] as const) {
		const night = crowdOf(season, 'clear', 4);
		expect(night.west + night.east + watch(night)).toBe(0);
	}
	expect(crowdOf('summer', 'storm', 15).east).toBe(0);
});

test('one after the other: never two on the wave, each ride 19 to 31 seconds', () => {
	const seen = new Set<number>();
	for (let t = 0; t < 900; t += 0.5) {
		const r = riderNow(t, SUMMER);
		if (r) seen.add(r.ride);
		expect([...at(t, SUMMER).shown.keys()].filter((k) => k >= 20).length).toBeLessThanOrEqual(1);
	}
	expect(seen.size).toBeGreaterThan(20);
	for (const ride of seen) expect(Math.abs(lastsOf(ride) - 25)).toBeLessThanOrEqual(6);
});

test('everybody of the queue is somewhere, and only the wave is under a board that rides', () => {
	for (let t = 0; t < 300; t += 1.7) {
		const { shown } = at(t, SUMMER);
		// Whoever has just fallen is under water for a moment.
		expect(shown.size).toBeGreaterThanOrEqual(SUMMER.west + SUMMER.east - 1);
		expect(shown.size).toBeLessThanOrEqual(SUMMER.west + SUMMER.east);
	}
});

test('nobody floats and nobody sinks: feet on the ground, one of them at least', () => {
	let hang = 0;
	for (let t = 0; t < 200; t += 0.9)
		for (const [row, shown] of at(t, SUMMER).shown) {
			const { stage } = shown;
			const [x, z] = [stage[9]!, stage[11]!];
			if (row >= 20 || (x > westAt(z) + 0.02 && x < eastAt(z) - 0.02)) continue;
			// A foot's joint lies 8.5 cm over the ground it stands on. One may still hang over the
			// wall while its owner climbs out.
			const feet = [B.footL, B.footR].map((f) => joint(shown, f));
			const dry = feet.filter(([fx, , fz]) => fx < westAt(fz) || fx > eastAt(fz));
			const heights = dry.map((f) => f[1] - stage[10]!);
			// Both feet over the water: one hangs on one's hands at the wall, for less than a second.
			if (!dry.length && Math.min(Math.abs(x - westAt(z)), Math.abs(x - eastAt(z))) < 0.35) {
				hang++;
				continue;
			}
			expect(dry.length).toBeGreaterThan(0);
			expect(Math.min(...heights)).toBeGreaterThan(0.03);
			expect(Math.min(...heights)).toBeLessThan(0.17);
			const ground = x < 911 && z > -684.5 && z < -679 ? ZERO + 0.6 : landAt(x, z);
			expect(Math.abs(stage[10]! - ground)).toBeLessThan(0.02);
		}
	expect(hang).toBeLessThan(12);
});

test('bones keep their length in every pose and at every second', () => {
	const limbs = [B.upperL, B.foreL, B.upperR, B.foreR, B.thighL, B.shinL, B.thighR, B.shinR];
	const long = (a: number, b: number) => far([...JOINT[a]!], [...JOINT[b]!]);
	const check = (s: Shown, size: number) => {
		for (const a of limbs)
			expect(Math.abs(far(joint(s, a), joint(s, a + 1)) / size - long(a, a + 1))).toBeLessThan(
				0.012
			);
	};
	const flat = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
	for (const poses of [WAIT, RIDE, SIT, LEAN, OUT])
		for (const pose of Object.values(poses))
			check({ bones: solve(pose, newBones()), stage: flat }, 1);
	for (let t = 0; t < 150; t += 1.3)
		for (const shown of at(t, SUMMER).shown.values())
			check(shown, Math.hypot(shown.stage[0]!, shown.stage[1]!, shown.stage[2]!));
});

test('a wrist bends towards the palm, never sideways', () => {
	const bones = solve(SIT.knees, newBones());
	for (const hand of [B.handL, B.handR]) {
		const [fore, thumb] = [(hand - 1) * FLOATS + 3, hand * FLOATS + 6];
		const along = [0, 1, 2].reduce((sum, r) => sum + bones[fore + r]! * bones[thumb + r]!, 0);
		expect(along).toBeCloseTo(0, 5);
	}
});

test('nobody jumps from one place to another between two pictures', () => {
	const step = 1 / 30;
	const before = new Map<number, number[]>();
	for (let t = 0; t < 160; t += step) {
		const { shown } = at(t, SUMMER);
		for (const row of [...before.keys()]) if (!shown.has(row)) before.delete(row);
		for (const [row, s] of shown) {
			const now = joint(s, B.chest);
			const was = before.get(row);
			if (was) expect(far(now, was) / step).toBeLessThan(9);
			before.set(row, now);
		}
	}
}, 60000);

test('the board of a rider lies on the water, before the crest and between the walls', () => {
	const r = newRiding();
	for (let ride = 0; ride < 12; ride++)
		for (let t = 3; t < lastsOf(ride); t += 0.37) {
			const time = beginOf(ride) + JUMP + t;
			ridingAt(ride, ride % 2 ? 'west' : 'east', time, r);
			// It touches somewhere along its middle, bridges the hollow of the face and is never buried.
			const gaps = [-0.6, -0.4, -0.2, 0, 0.2, 0.4].map((a) => {
				const [x, z] = [r.x + Math.sin(r.yaw) * a, r.z - Math.cos(r.yaw) * a];
				return r.y + a * Math.sin(r.pitch) - surfaceAt(x, z, time)!.level;
			});
			expect(Math.min(...gaps)).toBeGreaterThan(-0.07);
			expect(Math.min(...gaps)).toBeLessThan(0.05);
			const u = (r.x - WAVE.at[0]) * WAVE.down[0] + (r.z - WAVE.at[1]) * WAVE.down[1];
			const before = u - crestAt(r.v, time);
			expect(before).toBeGreaterThan(-1.8);
			expect(before).toBeLessThan(-0.7);
			expect(r.x).toBeGreaterThan(westAt(r.z) + 1.2);
			expect(r.x).toBeLessThan(eastAt(r.z) - 1.2);
		}
});

test('at the fifth second he stands as in May 2014: turned back, the nose nearly up the stream', () => {
	const { yaw, v } = ridingAt(0, 'east', 5, newRiding());
	const off = yaw - Math.atan2(-WAVE.down[0], WAVE.down[1]);
	expect(off).toBeGreaterThan(0.1);
	expect(off).toBeLessThan(0.4);
	expect(v).toBeGreaterThan(2.4);
});

test('a body is one closed crowd of points that a card can carry', () => {
	const g = grow(standing(SURFERS[0]!, 1));
	expect(g.count).toBeLessThan(10000);
	const [fine, middle, plain] = g.models.map((m) => m.length / 3) as [number, number, number];
	expect([fine < 16000, middle < 4500, plain < 700]).toEqual([true, true, true]);
	for (const list of g.models) for (const k of list) expect(k).toBeLessThan(g.count);
	for (let i = 0; i < g.count * 4; i += 4)
		expect(g.shares[i]! + g.shares[i + 1]! + g.shares[i + 2]!).toBe(255);
	// Skin, suit and board show their outer side; strands of hair have two.
	const at = (of: ArrayLike<number>, i: number) =>
		new Vector3().fromArray(of, g.models[0]![i]! * 4);
	let inside = 0;
	for (let i = 0; i < fine * 3; i += 3) {
		if (g.shares[g.models[0]![i]! * 4 + 3] === PAINT.strand) continue;
		const skin = new Triangle(at(g.place, i), at(g.place, i + 1), at(g.place, i + 2));
		if (skin.getNormal(new Vector3()).dot(at(g.normal, i)) < 0) inside++;
	}
	expect(inside).toBeLessThan(300);
});

test('watchers stand and sit on what is there: the pavement, the land, or the beam', () => {
	for (const w of WATCHERS_BY) {
		const [x, h, z] = w.at;
		if (w.on !== undefined) expect(WATCHERS_BY[w.on]!.at).toEqual(w.at);
		else if (h === BRIDGE.footway) expect(z).toBeGreaterThan(bridgeZ(x));
		else if (h > 1.8 && h < 2.1) expect(w.kind).toBe('sit');
		else expect(Math.abs(ZERO + h - landAt(x, z))).toBeLessThan(0.08);
	}
});

test('whoever falls throws up water where the body goes in, and only then', () => {
	const round = new Round(new Ledger() as never, { stand: [], ride: [] }, () => 0);
	const out = newRiding();
	const end = beginOf(0) + JUMP + lastsOf(0);
	const wet = [-1, 1.4, 0.7].map((t) => round.splash(end + t, SUMMER, out));
	expect(wet).toEqual([false, false, true]);
	expect(Math.abs(out.x - WAVE.at[0])).toBeLessThan(6);
	expect(Math.abs(out.y - surfaceAt(out.x, out.z, end + 0.7)!.level)).toBeLessThan(1e-6);
});

test('they sit over the water only in the warm half of the year', () => {
	const sitting = (season: Season) =>
		WATCHERS_BY.filter((w) => w.kind === 'sit' && comes(w, crowdOf(season, 'clear', 14))).length;
	expect(sitting('summer')).toBeGreaterThan(4);
	expect(sitting('autumn')).toBe(0);
	expect(sitting('winter')).toBe(0);
});

test('near and far the whole crowd stays within its share of the budget', () => {
	const body = grow(standing(SURFERS[0]!, 1));
	const bind = solve(WAIT.underRight, newBones());
	const rows = SURFERS.length + RIDERS.length + WATCHERS_BY.length + 3;
	const people = new People(Array.from({ length: rows }, () => ({ grown: body, bind })));
	const update = (x: number, y: number, z: number, fov: number, look: [number, number, number]) => {
		const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 9000);
		camera.position.set(x, ZERO + y, z);
		camera.lookAt(look[0], ZERO + look[1], look[2]);
		camera.updateMatrixWorld();
		const air = { season: 'summer', weather: 'clear', hour: 15 };
		people.update({ dt: 1 / 60, time: 5, camera, air } as never);
		return people.triangles;
	};
	// Over the shoulders of those who sit by the bridge: the most there ever is to draw.
	const near = update(904.4, 3.33, -671.79, 30.1, [911.34, 1.62, -678.78]);
	expect(near.seen).toBeLessThan(112000);
	expect(near.shaded).toBeLessThan(36000);
	expect(update(912.6, 1.7, -696, 42, [911.3, 0.5, -680]).seen).toBeLessThan(120000);
	update(911, 260, -681, 40, [911, 0, -680]);
	expect(people.object.visible).toBe(false);
	// One draw call for all bodies, one for their shadows, one for the spray, one under water.
	let meshes = 0;
	people.object.traverse((o) => o instanceof Mesh && meshes++);
	expect(meshes).toBe(4);
	people.dispose();
});

// ---- the ride of one's own -------------------------------------------------------------------
type Hand = (b: Board | null, t: number, wish: Wish) => void;
/** Takes the board, jumps, and rides as the hand says; gives back every camera. */
function go(hand: Hand, start: number, long: number, dt = 1 / 60) {
	const surfing = new Surfing();
	surfing.board(start);
	const wish = newWish();
	const cams: Cam[] = [];
	for (let i = 0; i * dt < long; i++) {
		const t = i * dt;
		Object.assign(wish, newWish(), { act: Math.abs(t - 1) < dt / 2 });
		hand(surfing.phase === 'ride' ? surfing.board_ : null, t, wish);
		cams.push({ ...surfing.step(wish, dt, start + t) });
	}
	return { surfing, cams };
}
const off: Hand = () => {};
/** The calm hand of a film, but it answers a tenth of a second late, as a person does. */
function late(n: number): Hand {
	const said: [number, number][] = [];
	return (b, t, wish) => {
		if (!b) return;
		said.push(calm(b, t + n / 0.75));
		[wish.side, wish.ahead] = said.length > 6 ? said[said.length - 7]! : [0, 0];
	};
}

test('the same hands make the same ride, to the last digit', () => {
	const [a, b] = [go(late(1), 40, 25), go(late(1), 40, 25)];
	expect(a.cams).toEqual(b.cams);
	expect(a.surfing.lasted).toBe(b.surfing.lasted);
});

test('hands off, one is in the water within seconds; a calm hand carves for as long as it likes', () => {
	const idle = Array.from({ length: 12 }, (_, i) => go(off, i * 11.3, 30).surfing.lasted);
	expect(idle.sort((a, b) => a - b)[6]!).toBeLessThan(10);
	let stood = 0;
	for (let i = 0; i < 12; i++) if (go(late(i), i * 11.3, 45).surfing.phase === 'ride') stood++;
	expect(stood).toBeGreaterThanOrEqual(10);
});

test('whoever leans too far falls, to the side he leaned to', () => {
	for (const side of [1, -1]) {
		const { surfing } = go((b, _, wish) => b && (wish.side = side), 20, 2.9);
		expect(['fall', 'under']).toContain(surfing.phase);
		expect(surfing.lost).toBe('balance');
		expect(Math.sign(surfing.tips)).toBe(side);
	}
});

test('after a fall one is carried fifteen metres, climbs out and stands on dry land', () => {
	const { surfing, cams } = go((b, _, wish) => b && (wish.side = 1), 20, 40);
	expect(surfing.phase).toBe('out');
	const spot = surfing.landing()!;
	expect(WAVE.at[1] - spot.z).toBeGreaterThan(CARRIED - 2);
	expect(WAVE.at[1] - spot.z).toBeLessThan(CARRIED + 4);
	expect(spot.x).toBeLessThan(westAt(spot.z));
	expect(spot.y).toBeCloseTo(landAt(spot.x, spot.z), 5);
	// Under water once, for a second or so, and never through the bed.
	const deep = cams.filter((c) => {
		const w = surfaceAt(c.x, c.z, 20);
		return w && c.y < w.level - 0.1;
	});
	expect(deep.length / 60).toBeGreaterThan(0.7);
	expect(deep.length / 60).toBeLessThan(3);
	expect(surfing.leave()).toEqual(spot);
	expect(surfing.nearest(START.x, START.z)).not.toBeNull();
});

test('one key takes a walker through all of it, from the deck and back on to the bank', () => {
	const surfer = new Surfer(new Surfing());
	const eyes = { ...newCam(), x: START.x - 1, y: ZERO + 2.3, z: START.z + 0.5 };
	const wish = newWish();
	const said: string[] = [];
	const act = (at: number) => at === 30 || at === 120;
	for (let i = 0; i < 3000; i++) {
		Object.assign(wish, newWish(), { act: act(i), side: i > 200 ? 1 : 0 });
		const { does, cam, left } = surfer.step(wish, 1 / 60, 40 + i / 60, eyes);
		if (does && does !== said.at(-1)) said.push(does);
		expect(cam === null).toBe(i < 30);
		if (!left) continue;
		expect(left.y).toBeCloseTo(landAt(left.x, left.z), 5);
		expect(surfer.surfing.phase).toBe('none');
		break;
	}
	expect(said).toEqual(['take', 'jump', 'let go']);
});

test('the eyes never jump: no step longer than a fall is fast', () => {
	const { cams } = go(late(3), 60, 30);
	for (let i = 1; i < cams.length; i++) {
		const [a, b] = [cams[i - 1]!, cams[i]!];
		expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * 60).toBeLessThan(9);
	}
});

test('nobody jumps in while the wave is taken, and the queue waits for whoever rides', () => {
	const surfing = new Surfing();
	surfing.board(0);
	surfing.taken = true;
	const wish = { ...newWish(), act: true };
	for (let i = 0; i < 120; i++) surfing.step(wish, 1 / 60, i / 60);
	expect(surfing.phase).toBe('wait');
	surfing.taken = false;
	for (let i = 120; i < 200; i++) surfing.step(wish, 1 / 60, i / 60);
	expect(surfing.phase).not.toBe('wait');

	const [first, second] = [beginOf(1), beginOf(2)];
	putOff(first + 20);
	expect(beginOf(0)).toBe(-12);
	expect(beginOf(1)).toBe(first);
	expect(beginOf(2)).toBe(second);
	putOff(second - 1);
	putOff(second - 0.5);
	expect(beginOf(2)).toBe(second);
	expect(riderNow(second - 0.1, SUMMER)).toBeNull();
});

test('a machine of thirty pictures a second rides like one of sixty', () => {
	const [slow, fast] = [go(off, 33, 3, 1 / 30), go(off, 33, 3, 1 / 60)];
	const [a, b] = [slow.cams.at(-1)!, fast.cams.at(-1)!];
	expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.25);
});
