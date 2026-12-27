// Fellow riders one can touch: the city's own people in the seats, their hands on the bars, never
// more of them than a graphics card likes, and what one sees of one's own car before one's knees.
import { expect, test } from 'bun:test';
import { Matrix4, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { Library } from '../engine/people/library';
import { PAINT } from '../engine/people/models/paint';
import { B } from '../engine/people/motion/bones';
import { FairWardrobe, sewn } from '../engine/wiesn/crowd/clothes';
import { onField } from '../engine/wiesn/layout';
import type { Clay } from '../engine/wiesn/look/clay';
import { Yard } from '../engine/wiesn/look/yard';
import { FairRides } from '../engine/wiesn/ride';
import { DISC, sitterAt, slips } from '../engine/wiesn/ride/disc';
import { LOOKS, RideLooks } from '../engine/wiesn/ride/look';
import { lookOf, MOST } from '../engine/wiesn/ride/look/close';
import { missed } from '../engine/wiesn/ride/look/close.glsl';
import { CUT, POSES, STYLES } from '../engine/wiesn/ride/look/folk';
import { DOWN, KNUCKLE, rowsFor, WAYS, WIDE } from '../engine/wiesn/ride/look/grips';
import { wiesnLand } from '../engine/wiesn/seam';
import { toField } from '../engine/wiesn/site';
import { ground } from './read';

const land = onField(wiesnLand(ground()));
const fair = new FairRides(land);
/** The eye of somebody in the first free seat, in the city's metres and in the field's. */
function eyeAt(name: string, time: number): Vector3 {
	const { ride, into } = fair.all.find((s) => s.ride.name === name)!;
	const c = ride.carriers[0]!;
	const { at, eye = 1.2 } = (c.other?.(time) ?? c.room).seats[0]!;
	const e = new Vector3(at[0], at[1] + eye, at[2]);
	return e.applyMatrix4(c.at(time, new Matrix4())).applyMatrix4(into);
}

test('palms lie on the bar, the chain or the wheel before them', () => {
	for (const { ride } of fair.all) {
		const hands = ride.holds?.hands;
		if (!hands || ride.name === 'crinoline' || ride.name === 'disc' || ride.name === 'slide')
			continue;
		const manner = ride.name === 'cars' ? 'wheel' : ride.mates[0]!.pose!;
		const bar = new Vector3(hands.at[0], hands.at[1] + DOWN, -hands.at[2]);
		const way = new Vector3(hands.way[0], hands.way[1], -hands.way[2]).normalize();
		// The circle of the closed fingers has the bar in its middle, and they go round it, not along.
		const round = new Vector3(KNUCKLE.x - hands.thick - 0.0095, KNUCKLE.y, KNUCKLE.z);
		for (let k = 0; k < WAYS; k++) {
			const at = B.handR * 3 * 4;
			const own = rowsFor(manner, POSES[manner], ride, k).slice(at, at + 12);
			const m = new Matrix4().fromArray([...own, 0, 0, 0, 1]).transpose();
			const off = round.clone().applyMatrix4(m).distanceTo(bar);
			const along = Math.abs(new Vector3(0, -1, 0).transformDirection(m).dot(way));
			expect([ride.name, k, off < 0.02, along < 0.5]).toEqual([ride.name, k, true, true]);
		}
		const rows = rowsFor(manner, POSES[manner], ride);
		expect(rows).toHaveLength(WIDE * 3 * 4);
	}
});

test('breeches leave no hip bare on riders further off', () => {
	const bare = STYLES.flatMap((style) => CUT.legs(style)?.corners ?? []).filter(
		({ paint, p }) => paint === PAINT.skin && p[1] > 0.7
	);
	expect(bare).toEqual([]);
});

test('those close by are the city’s people, few enough and with hands that find the way back', () => {
	const yard = new Yard();
	const looks = new RideLooks(yard);
	for (const _ of looks.raise(land)) void _;
	yard.build(new MeshStandardMaterial(), 'rides');
	for (const _ of sewn()) void _;
	const library = new Library();
	const wardrobe = new FairWardrobe(library);
	const texture = library.texture();
	const steps = looks.dress({ library, wardrobe, texture }, new Matrix4());
	let step = steps.next();
	while (!step.done) step = steps.next();
	const close = step.value;
	expect([...missed]).toEqual([]);
	let most = 0;
	for (const { ride } of fair.all)
		for (const quality of ['high', 'low'] as const) {
			const time = 301;
			const { x, y, z } = eyeAt(ride.name, time);
			const [a, b] = toField(x, z);
			const camera = new PerspectiveCamera(62, 16 / 9, 0.1, 900);
			camera.position.set(a, y, b);
			camera.updateMatrixWorld();
			looks.update({ time, camera, quality } as never, camera.position, true);
			const { people, triangles, lost } = close.shown;
			expect(lost).toBe(0);
			expect(people).toBeLessThanOrEqual(MOST[quality][2]);
			if (quality === 'high') most = Math.max(most, triangles);
		}
	expect(most).toBeGreaterThan(10_000);
	expect(most).toBeLessThan(90_000);
}, 60_000);

/** All corners of the shape a ride moves with its first car. */
function own(name: string): Vector3[] {
	const { ride } = fair.all.find((s) => s.ride.name === name)!;
	const shapes: Clay[] = [];
	let first: Clay | undefined;
	const yard = { kind: (l: { shape: Clay }) => shapes.push(l.shape) - 1, put: () => 0 } as never;
	const move = (kind: number) => {
		first ??= shapes[kind];
	};
	for (const _ of LOOKS[name]!({ yard, still() {}, move }, ride) ?? []) void _;
	const { p } = first!;
	return Array.from({ length: p.length / 3 }, (_, i) => new Vector3().fromArray(p, i * 3));
}
/** How far under the level of the eyes the highest thing straight ahead is, in degrees. */
function before(name: string, seat: readonly [number, number, number]): number {
	const eye = new Vector3(seat[0], seat[1] + 0.77, seat[2]);
	let least = 90;
	for (const p of own(name)) {
		const [x, y, z] = [p.x - eye.x, p.y - eye.y, p.z - eye.z];
		if (z < 0.3 || Math.abs(x) > 0.75 * z) continue;
		least = Math.min(least, (Math.atan2(-y, Math.hypot(x, z)) * 180) / Math.PI);
	}
	return least;
}
test('one sees the car, the log and the wheel one sits behind, but over them', () => {
	for (const name of ['mouse', 'cars', 'ghosts']) {
		const [c] = fair.all.find((s) => s.ride.name === name)!.ride.carriers;
		const { at, eye = 1.2 } = c!.room.seats[0]!;
		const down = before(name, [at[0], at[1] + eye - 0.77, at[2]]);
		// Half the picture is 31 degrees high; heads are held a little low.
		expect([name, down > 14, down < 38]).toEqual([name, true, true]);
	}
});

test('whoever the disc has thrown off sits beside the others at the rim, not in them', () => {
	const m = new Matrix4();
	let least = 9;
	for (let round = 0; round < 30; round++)
		for (let t = 40; t < DISC.cycle - 13.5; t += 1.5) {
			const time = round * DISC.cycle + t;
			// Four seconds after the wood let go of them they have come to rest.
			const down = Array.from({ length: 13 }, (_, i) => i + 1)
				.filter((k) => t > slips(k, round) + 4)
				.map((k) => new Vector3().setFromMatrixPosition(sitterAt(k)(time, m)));
			for (const [i, a] of down.entries())
				for (const b of down.slice(i + 1)) least = Math.min(least, a.distanceTo(b));
		}
	expect(least).toBeGreaterThan(0.55);
});

test('nobody rides in a short skirt, and where people face each other nobody in any', () => {
	const facing = ['boats', 'disc', 'slide'];
	for (const { ride } of fair.all)
		for (const mate of ride.mates) {
			const { pieces } = lookOf(mate, ride.name);
			expect(pieces.filter((name) => name === 'skirt' || name === 'dress')).toEqual([]);
			if (facing.includes(ride.name)) expect(pieces).not.toContain('dirndl');
		}
});
