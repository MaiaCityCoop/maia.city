// Grass against what is known about grass: how leaves that stand every way pass light on, what a
// meadow reflects by measurement, how many blades a frame may cost, and that the question about
// the ground is answered the same however one has walked there.
import { expect, test } from 'bun:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { CORE, type Pt } from '../city/geo';
import { BENCHES, BUILDINGS, GARDEN, MEADOWS } from '../engine/lake/place';
import { FIELD } from '../engine/ground/kinds';
import { joints } from '../engine/meadow/blades';
import { groundGreen } from '../engine/meadow/city';
import { bare, type Green, type GreenAt, KINDS, REACH } from '../engine/meadow/contract';
import { Field } from '../engine/meadow/field';
import { withMap } from '../engine/meadow/lake';
import { layer, scatter, underSky } from '../engine/meadow/light';
import { patches, SIDE } from '../engine/meadow/noise';
import { density, EFFORT, FARTHER, part, perSquare, rings } from '../engine/meadow/rings';
import { frostOf, YEAR } from '../engine/meadow/seasons';
import { Squares, WORDS } from '../engine/meadow/squares';
import { Window } from '../engine/meadow/window';

/** A steady row of numbers in 0..1. */
const dice = (seed: number) => () => {
	seed = (seed * 16807) % 2147483647;
	return seed / 2147483647;
};
const deg = Math.PI / 180;

test('leaves standing every way scatter light as counted leaf by leaf', () => {
	const roll = dice(11);
	for (const between of [10, 60, 110, 170]) {
		const [sun, eye] = [
			[1, 0, 0],
			[Math.cos(between * deg), Math.sin(between * deg), 0]
		];
		let sum = 0;
		const n = 200_000;
		for (let i = 0; i < n; i++) {
			const y = roll() * 2 - 1;
			const turn = roll() * Math.PI * 2;
			const flat = Math.sqrt(1 - y * y);
			const leaf = [Math.cos(turn) * flat, y, Math.sin(turn) * flat];
			const dot = (a: number[]) => a[0]! * leaf[0]! + a[1]! * leaf[1]! + a[2]! * leaf[2]!;
			const [a, b] = [dot(sun!), dot(eye!)];
			sum += (a * b > 0 ? 0.12 : 0.15) * Math.abs(a * b);
		}
		expect(scatter(0.12, 0.15, between * deg)).toBeCloseTo(sum / n, 3);
	}
});

test('a lawn returns the light field measurements know: dark, green, brighter against the sun', () => {
	const { leaf, through } = YEAR.summer;
	const seen = (between: number, sun: number, eye: number) =>
		leaf.map((l, i) => layer(l, through[i]!, between * deg, sun, eye));
	// Straight down at a high sun, as a satellite or a field spectrometer looks: green 0.05 to 0.12,
	// red and blue 0.02 to 0.07 (ASD spectra of lawn grass, ECOSTRESS library). Relative to a level sheet.
	const down = seen(30, Math.sin(60 * deg), 1).map((v) => v / Math.sin(60 * deg));
	expect(down[1]).toBeGreaterThan(0.03);
	expect(down[1]).toBeLessThan(0.12);
	expect(down[0]!).toBeLessThan(down[1]! * 0.8);
	expect(down[2]!).toBeLessThan(down[1]! * 0.4);
	// Against a low sun light shines through, and what shines through leaves has no blue in it.
	const [with_, against] = [seen(40, 0.2, 0.08), seen(165, 0.2, 0.08)];
	expect(against[2]! / against[1]!).toBeLessThan((0.7 * with_[2]!) / with_[1]!);
	// Under a grey sky a deep sward returns less than one leaf does.
	leaf.forEach((l, i) => expect(underSky(l, through[i]!)).toBeLessThan(l));
});

test('the year: green in spring, yellower in August, brown and low in winter, frost only then', () => {
	const green = (s: keyof typeof YEAR) => YEAR[s].leaf[1] / YEAR[s].leaf[0];
	expect(green('spring')).toBeGreaterThan(green('summer'));
	expect(green('summer')).toBeGreaterThan(green('winter'));
	expect(YEAR.winter.tall).toBeLessThan(YEAR.summer.tall * 0.7);
	expect(YEAR.winter.dry).toBeGreaterThan(YEAR.spring.dry * 2);
	expect(YEAR.spring.daisy).toBeGreaterThan(YEAR.summer.daisy);
	const still = { rain: 0, wind: 2, cover: 0.16, wet: 0 };
	expect(frostOf({ season: 'winter', hour: 8, ...still })).toBeGreaterThan(0.9);
	expect(frostOf({ season: 'winter', hour: 14, ...still })).toBe(0);
	expect(frostOf({ season: 'winter', hour: 8, ...still, cover: 0.95 })).toBe(0);
	expect(frostOf({ season: 'summer', hour: 5, ...still })).toBe(0);
});

test('rings share the blades between them without a gap', () => {
	for (const quality of ['high', 'medium', 'low'] as const) {
		const { blades, reach } = EFFORT[quality];
		const all = rings(reach);
		expect(all[0]!.from).toBe(0);
		expect(all.at(-1)!.to).toBeCloseTo(reach);
		for (let d = 0.5; d < reach * 0.88; d += 0.37)
			expect(all.reduce((a, r) => a + part(r, d), 0)).toBeCloseTo(1, 6);
		for (const ring of all) {
			const needed = density(Math.max(ring.from, 0.1), blades, reach) * ring.side ** 2;
			expect(perSquare(ring, blades, reach)).toBeGreaterThanOrEqual(needed);
		}
	}
});

test('a frame lays a few hundred thousand blades and stays under a million triangles', () => {
	const most = { high: 1_100_000, medium: 640_000, low: 280_000 };
	const squares = new Squares();
	const flat = { edge: () => REACH, floor: () => 0 };
	const lots = [0, 1].map(() => ({ squares: new Float32Array(220 * WORDS), n: 0 }));
	const [near, far] = [lots[0]!, lots[1]!];
	/** Plants and triangles of everything a camera sees that stands on a lawn. */
	const count = (many: number, reach: number, cap: number, each: (from: number) => number) => {
		let [plants, triangles] = [0, 0];
		for (const ring of rings(reach)) {
			squares.fill(ring, 0.7, flat, [near, far]);
			expect(near.n).toBeLessThan(220);
			[near, far].forEach(({ n }, k) => {
				const from = ring.from * (k ? FARTHER : 1);
				const one = Math.min(perSquare(ring, many, reach, from), cap * ring.side ** 2 + 2);
				plants += one * n;
				triangles += one * n * each(ring.from);
			});
		}
		return { plants, triangles };
	};
	for (const [fov, high, down] of [
		[42, 1.7, -1.1],
		[55, 1.65, -0.6],
		[50, 1.2, -1.2],
		[50, 8, -6]
	] as const) {
		const camera = new PerspectiveCamera(fov, 16 / 9, 0.3, 9000);
		camera.position.set(1600.3, high, -1300.2);
		camera.lookAt(1596, high + down, -1314);
		camera.updateMatrixWorld();
		squares.look(camera, 1600, -1300);
		for (const quality of ['high', 'medium', 'low'] as const) {
			const { blades, reach, flowers, flowerReach } = EFFORT[quality];
			const grass = count(blades, reach, Infinity, (from) => joints(from) * 2 - 1);
			const bloom = count(flowers, flowerReach, 190, (from) => (from < 6 ? 7 : 2));
			expect(grass.plants).toBeLessThan(400_000);
			expect(grass.triangles + bloom.triangles).toBeLessThan(most[quality]);
		}
	}
});

const hills: GreenAt = (x, z, out: Green) => {
	bare(out);
	out.edge = Math.sin(x / 9) * 3 + Math.cos(z / 7) * 2;
	out.wear = 0.5 + 0.5 * Math.sin(x / 5 + z / 11);
	out.meadow = x > 0 ? 1 : 0;
	out.mow = z > 0 ? 1 : null;
	return out;
};

test('the window on the ground tells the same after any walk', () => {
	const walked = new Window(hills, () => 1, { side: 64, step: 0.5 });
	const roll = dice(5);
	let [x, z] = [3, -8];
	for (let i = 0; i < 300; i++) {
		x += (roll() - 0.45) * 6;
		z += (roll() - 0.55) * 6;
		walked.move(x, z, 400);
	}
	walked.move(x, z, Infinity);
	const straight = new Window(hills, () => 1, { side: 64, step: 0.5 });
	straight.move(x, z, Infinity);
	expect(walked.look).toEqual(straight.look);
	expect(walked.kind).toEqual(straight.kind);
	const told = straight.at(x + 5, z - 4);
	const truth = hills(x + 5, z - 4, {} as Green);
	expect(told).toBeCloseTo(Math.max(-REACH, Math.min(REACH, truth.edge)), 0);
});

test('a film that cuts to the next meadow finds its grass there in the first picture', () => {
	const cut = new Field(hills, () => 1);
	cut.update(new Vector3(0, 2, 0), 0);
	cut.update(new Vector3(99, 2, 40), 0);
	const straight = new Field(hills, () => 1);
	straight.update(new Vector3(99, 2, 40), 0);
	for (const [x, z] of [
		[99, 40],
		[150, 80],
		[60, -10]
	] as const)
		expect(cut.edge(x, z)).toBe(straight.edge(x, z));
});

test('the patches of a lawn are spread evenly and fit themselves at the border', () => {
	const data = patches();
	for (const channel of [0, 1]) {
		let low = 0;
		for (let i = channel; i < data.length; i += 4) if (data[i]! < 64) low++;
		expect(low / (SIDE * SIDE)).toBeCloseTo(0.25, 1);
		let jump = 0;
		for (let j = 0; j < SIDE; j++)
			jump = Math.max(
				jump,
				Math.abs(data[(j * SIDE + SIDE - 1) * 4 + channel]! - data[j * SIDE * 4 + channel]!)
			);
		expect(jump).toBeLessThan(90);
	}
	expect(KINDS.lawn.tall).toBeLessThan(KINDS.meadow.tall);
});

test('the lake: wild flowers where the map has them, no grass in houses, bare earth at benches', () => {
	const open = { at: () => ({ bank: 60, way: 9, crowns: 0, hard: 0 }) };
	const green = withMap((_x, _z, out) => {
		bare(out);
		out.edge = REACH;
		out.meadow = 1;
		return out;
	}, open);
	const out = bare({} as Green);
	const middle = (ring: readonly Pt[]) =>
		[0, 1].map((k) => ring.reduce((sum, p) => sum + p[k]!, 0) / ring.length) as [number, number];
	const sown = MEADOWS.find((m) => m.name === 'Wildblumenfläche')!;
	expect(green(...middle(sown.rings[0]!), out).flowers).toBeGreaterThan(0.5);
	expect(out.meadow).toBeLessThan(0.5);
	expect(green(...middle(GARDEN), out).edge).toBeLessThan(0);
	for (const { ring } of BUILDINGS.filter((b) => b.ring.length < 6))
		expect(green(...middle(ring), out).edge).toBeLessThan(0);
	const trodden = BENCHES.filter((b) => {
		const [x, z] = [b.x + Math.sin(b.turn) * 0.7, b.z - Math.cos(b.turn) * 0.7];
		return green(x, z, out).wear > 0.5;
	});
	expect(trodden.length).toBe(BENCHES.length);
});

test('the city ground: a lawn drawn into its field comes back with its border and its kerb', () => {
	const { size, step, steps } = FIELD;
	const all = size * size;
	const field = new Uint8Array(all * 4).fill(255 / steps[2], all * 2);
	// A lawn 20 metres wide from x 100.4 and z 50.7, with a kerb along its west side.
	const [west, north] = [100.4, 50.7];
	const over = (low: number, from: number) =>
		Math.min(Math.max(Math.min(low + step, from + 20) - Math.max(low, from), 0), step) / step;
	for (let j = 0; j < size; j++)
		for (let i = 0; i < size; i++) {
			const [x, z] = [CORE.minX + i * step, CORE.minZ + j * step];
			const share = over(x, west) * over(z, north);
			field[all + j * size + i] = Math.round((share * 255) / steps[1]);
			const off = Math.abs(x + step / 2 - west);
			if (off < 4) field[all * 2 + j * size + i] = Math.round((off / 4) * (255 / steps[2]));
		}
	const green = groundGreen(field);
	const out = bare({} as Green);
	for (let k = 0; k <= 40; k++) {
		const x = west - 1.6 + k * 0.08;
		expect(Math.abs(green(x, north + 10, out).edge - (x - west))).toBeLessThan(0.35);
	}
	expect(green(west + 10, north + 10, out).edge).toBe(REACH);
	expect(out.wear).toBeLessThan(0.05);
	expect(green(west - 30, north + 10, out).edge).toBe(-REACH);
	const besideKerb = Array.from(
		{ length: 30 },
		(_, k) => green(west + 0.2, north + 2 + k / 2, out).wear
	);
	expect(Math.max(...besideKerb)).toBeGreaterThan(0.25);
});
