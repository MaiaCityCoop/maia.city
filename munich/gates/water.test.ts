// The water against what water does: it never runs uphill, it never stands on a street, the same
// second finds it the same, and asking about it costs nothing that has to be cleaned up later.
import { expect, test } from 'bun:test';
import { falling, natural } from '../bake/water/fall';
import { valley } from '../bake/water/valley';
import type { Pt } from '../city/geo';
import { heightField } from '../city/height';
import { airFor } from '../engine/air';
import { answers } from '../engine/water/answer';
import { squeeze, unsqueeze, type WaterMeta } from '../engine/water/file';
import { lace } from '../engine/water/froth';
import { Sheet } from '../engine/water/sheet';
import { shared } from '../engine/water/index';
import { propsOn } from '../engine/water/stones';
import { answer, still, type Water, waterAt } from '../engine/water/surface';
import { calm, tideAt } from '../engine/water/tide';
import { RINGS, Wakes } from '../engine/water/wakes';
import { wallsOf } from '../engine/water/walls';
import { WAVE, WAVE_GLSL, waveAt } from '../engine/water/wave';
import { DAY, sunAt } from '../engine/sun';
import type { Season, Weather } from '../film/types';
import { asset, ground } from './read';

const height = ground();
const baked = asset<WaterMeta>('water');
const sheet = new Sheet(baked.meta, baked.arrays, height);
const tide = calm();
const wakes = new Wakes();
const at = (time: number, season: Season = 'summer', weather: Weather = 'clear') =>
	tideAt(tide, airFor(season, weather, 14, sunAt(DAY[season], 14)), time);
answer(answers(sheet, tide, wakes));
at(0);

/** The level the bake gave a place, without waves. */
const level = (x: number, z: number): number | null =>
	sheet.read(x, z) && sheet.here.edge > 0.3 ? sheet.here.level : null;

/** Tells whether a place lies within a few metres of any of these. */
function around(count: number, at: (i: number) => Pt): (x: number, z: number) => boolean {
	const near = new Set<string>();
	const cell = (v: number) => Math.floor(v / 3);
	for (let i = 0; i < count; i++) {
		const [x, z] = at(i);
		for (let k = 0; k < 9; k++)
			near.add(`${cell(x) + (k % 3) - 1},${cell(z) + Math.floor(k / 3) - 1}`);
	}
	return (x, z) => near.has(`${cell(x)},${cell(z)}`);
}

test('floating things drift down, never up: every current runs to lower or equal water', () => {
	let [worst, moved] = [0, 0];
	const { minX, minZ, wide, high } = baked.meta;
	for (let z = minZ + 7; z < minZ + high * 32; z += 23)
		for (let x = minX + 5; x < minX + wide * 32; x += 23) {
			let [px, pz] = [x, z];
			let last = level(px, pz);
			if (last === null || -sheet.here.bed < 0.1) continue;
			// Follow a leaf for up to 120 metres.
			for (let k = 0; k < 240; k++) {
				sheet.read(px, pz);
				const { flowX, flowZ, rough } = sheet.here;
				const speed = Math.hypot(flowX, flowZ);
				if (speed < 0.15 || rough > 0.6) break;
				px += (flowX / speed) * 0.5;
				pz += (flowZ / speed) * 0.5;
				const now = level(px, pz);
				if (now === null) break;
				worst = Math.max(worst, now - last);
				last = Math.min(last, now);
				moved++;
			}
		}
	expect(moved).toBeGreaterThan(20_000);
	// Baked levels are told in steps of half a centimetre and evened out between cells.
	expect(worst).toBeLessThan(0.03);
});

test('the Isar falls from the south to the north, in steps at its weirs', () => {
	// Along the middle of the river, from the Reichenbachbrücke to the Max-Joseph-Brücke.
	const marks: Pt[] = [
		[60, 1235],
		[262, 1062],
		[430, 1000],
		[1180, 62],
		[1467, -470],
		[1718, -1300]
	];
	const seen = marks.map(([x, z]) => {
		for (let r = 0; r < 60; r += 2)
			for (let a = 0; a < 6.3; a += 0.4) {
				const v = level(x + r * Math.cos(a), z + r * Math.sin(a));
				if (v !== null && -sheet.here.bed > 0.2) return v;
			}
		throw new Error(`no water near ${x}, ${z}`);
	});
	for (let i = 1; i < seen.length; i++) expect(seen[i]!).toBeLessThan(seen[i - 1]! + 0.01);
	expect(seen[0]! - seen.at(-1)!).toBeGreaterThan(5);
});

test('no street stands in the water unless a bridge carries it', () => {
	const { arrays } = asset('streets');
	const info = arrays.info as Uint16Array;
	const points = arrays.points as Int32Array;
	const count = info.length / 5;
	const over = baked.arrays.over as Int32Array;
	const near = around(over.length / 2, (i) => [over[i * 2]! / 100, over[i * 2 + 1]! / 100]);
	const wrong: string[] = [];
	let [first, looked] = [0, 0];
	for (let street = 0; street < count; street++) {
		// bake/index.ts writes five numbers a street; the last is how many points it has.
		const n = info[street * 5 + 4]!;
		for (let i = 1; i < n; i++) {
			const [ax, az] = [points[(first + i - 1) * 2]! / 100, points[(first + i - 1) * 2 + 1]! / 100];
			const [bx, bz] = [points[(first + i) * 2]! / 100, points[(first + i) * 2 + 1]! / 100];
			const steps = Math.max(Math.ceil(Math.hypot(bx - ax, bz - az)), 1);
			for (let k = 0; k <= steps; k++) {
				const [x, z] = [ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps];
				looked++;
				if (near(x, z)) continue;
				if (waterAt(x, z, 0)) wrong.push(`${x.toFixed(0)},${z.toFixed(0)}`);
			}
		}
		first += n;
	}
	expect(looked).toBeGreaterThan(200_000);
	expect(wrong).toEqual([]);
});

test('Marienplatz is dry and the places everybody knows are wet', () => {
	expect(waterAt(0, 0, 3)).toBeNull();
	const wave = waterAt(WAVE.at[0], WAVE.at[1], 3, still())!;
	expect(wave.depth).toBeGreaterThan(0.5);
	expect(Math.hypot(wave.flowX, wave.flowZ)).toBeGreaterThan(3);
	const lake = waterAt(1480, -2470, 3, still())!;
	expect(lake.level).toBeCloseTo(-20.5, 1);
	expect(Math.hypot(lake.flowX, lake.flowZ)).toBeLessThan(0.05);
	expect(lake.depth).toBeGreaterThan(1.2);
});

test('the wave to surf stands a metre high and stays where it is', () => {
	const here = { lift: 0, foam: 0, speed: 0 };
	for (const time of [0, 1.7, 63.2]) {
		let [top, low, where] = [-9, 9, 0];
		for (let u = -7; u < 4; u += 0.05) {
			waveAt(WAVE.at[0] + WAVE.down[0] * u, WAVE.at[1] + WAVE.down[1] * u, time, here);
			if (here.lift > top) [top, where] = [here.lift, u];
			low = Math.min(low, here.lift);
		}
		expect(top - low).toBeGreaterThan(0.95);
		expect(top - low).toBeLessThan(1.45);
		expect(Math.abs(where)).toBeLessThan(0.5);
	}
});

test('the same second gives the same water, whatever was asked before', () => {
	const places: Pt[] = [WAVE.at as Pt, [1480, -2470], [262, 1062], [1467, -470]];
	const all = (time: number) => {
		at(time, 'autumn', 'storm');
		wakes.update(time, 1480, -2470);
		return places.map(([x, z]) => {
			const w = waterAt(x, z, time, still());
			return w && { ...w, up: [...w.up] };
		});
	};
	wakes.follow('swan', (t, spot) => {
		spot.x = 1480 + Math.cos(t / 9) * 8;
		spot.z = -2470 + Math.sin(t / 9) * 8;
	});
	const first = all(12.4);
	all(77);
	all(3);
	expect(all(12.4)).toEqual(first);
	wakes.forget('swan');
	at(0);
});

test('ten thousand questions leave nothing behind', () => {
	const out: Water = still();
	const ask = (n: number) => {
		let wet = 0;
		for (let i = 0; i < n; i++) if (waterAt(880 + (i % 60), -700 + (i % 47), i * 0.01, out)) wet++;
		return wet;
	};
	expect(ask(20_000)).toBeGreaterThan(1000);
	Bun.gc(true);
	const before = process.memoryUsage().heapUsed;
	const start = process.cpuUsage();
	ask(10_000);
	const took = process.cpuUsage(start).user / 1000;
	const grown = process.memoryUsage().heapUsed - before;
	// One small object a call would be over 300 KB; processor time, as others share the machine.
	expect(grown).toBeLessThan(60_000);
	expect(took).toBeLessThan(400);
	expect(waterAt(911, -690, 1, out)).toBe(out);
});

test('storms lift the Isar and leave the lake alone; ice comes only in winter', () => {
	const isar = () => waterAt(1467, -470, 5, still())!.level;
	at(5);
	const usual = isar();
	at(5, 'autumn', 'storm');
	expect(isar() - usual).toBeGreaterThan(0.4);
	expect(tide.brown).toBeGreaterThan(0.8);
	expect(tide.ice).toBe(0);
	at(5, 'winter', 'snow');
	expect(tide.ice).toBeGreaterThan(0.5);
	at(0);
});

test('rings run out, and more of them than there is room for do no harm', () => {
	const own = new Wakes();
	for (let i = 0; i < RINGS * 3; i++) own.drop(i, 0, i * 0.01);
	own.update(2, 0, 0);
	expect(own.alive).toBeLessThanOrEqual(RINGS);
	let most = 0;
	for (let x = 90; x < 150; x += 0.1) most = Math.max(most, Math.abs(own.height(x, 0, 2)));
	expect(most).toBeGreaterThan(0.005);
	expect(most).toBeLessThan(0.6);
	own.update(60, 0, 0);
	expect(own.alive).toBe(0);
});

test('a brook under rough land falls evenly, and stands up before a sill', () => {
	const rough = Float32Array.from({ length: 600 }, (_, i) => -i * 0.004 + Math.sin(i / 17) * 1.5);
	const even = falling(rough);
	for (let i = 1; i < even.length; i++) expect(even[i]!).toBeLessThanOrEqual(even[i - 1]!);
	const level = natural(rough, [{ at: 300, drop: 0.8 }]);
	for (let i = 1; i < level.length; i++)
		expect(level[i]!).toBeLessThanOrEqual(level[i - 1]! + 1e-4);
	// Some of the 80 cm goes into the water that banks up below the sill.
	expect(level[298]! - level[302]!).toBeGreaterThan(0.5);
});

test('the land is drawn to a brook and left alone elsewhere', () => {
	const box = { minX: 0, minZ: 0, maxX: 640, maxZ: 640 };
	const meta = { box, cols: 21, rows: 21, step: 32 };
	const cm = Int16Array.from({ length: 441 }, (_, i) => (i % 3 ? 300 : -500));
	const line: Pt[] = [
		[320, 0],
		[320, 640]
	];
	const out = valley(meta, cm, [{ line, far: [0, 640], level: new Float32Array(641) }]);
	const at = heightField(meta, out);
	for (let z = 10; z < 630; z += 9) {
		expect(at(322, z)).toBeGreaterThan(0.8);
		expect(at(322, z)).toBeLessThan(2.4);
	}
	expect(out[0]).toBe(cm[0]!);
	expect(out[440]).toBe(cm[440]!);
});

test('no slit opens between the banks and the land', () => {
	const walls = wallsOf(sheet).getAttribute('position');
	const walled = around(walls.count, (i) => [walls.getX(i), walls.getZ(i)]);
	// The surface as its mesh draws it: known at whole metres, straight in between.
	const corner = (x: number, z: number) =>
		sheet.read(x, z) ? sheet.here.level + sheet.here.bed : Number.NaN;
	const mesh = (x: number, z: number) => {
		const [c, r, u, v] = [Math.floor(x), Math.floor(z), x - Math.floor(x), z - Math.floor(z)];
		const north = corner(c, r) * (1 - u) + corner(c + 1, r) * u;
		return north * (1 - v) + (corner(c, r + 1) * (1 - u) + corner(c + 1, r + 1) * u) * v;
	};
	const points = baked.arrays.ringPoints as Int32Array;
	let [open, all, first] = [0, 0, 0];
	for (const size of baked.arrays.ringSizes as Uint16Array) {
		for (let i = 0; i < size; i++) {
			const [a, b] = [(first + i) * 2, (first + ((i + 1) % size)) * 2];
			const [ax, az] = [points[a]! / 100, points[a + 1]! / 100];
			const [dx, dz] = [points[b]! / 100 - ax, points[b + 1]! / 100 - az];
			const long = Math.hypot(dx, dz);
			for (let d = 0; d < long; d += 2) {
				const [x, z] = [ax + (dx * d) / long, az + (dz * d) / long];
				const top = mesh(x, z);
				if (Number.isNaN(top) || walled(x, z)) continue;
				all++;
				if (height(x, z) - top > 0.12) open++;
			}
		}
		first += size;
	}
	expect(all).toBeGreaterThan(10_000);
	expect(open / all).toBeLessThan(0.02);
});

/** The shader's wave as a function here: its text uses little that differs from our own. */
function drawnWave(): (x: number, z: number, time: number) => [number, number, number] {
	const body = WAVE_GLSL.replace(/\/\/\/?.*|\/\*\*.*?\*\//g, '')
		.replace(
			/vec2 (\w+) = at - vec2\(([^,]+), ([^)]+)\)/,
			'const $1 = [at[0] - ($2), at[1] - ($3)]'
		)
		.replace(/vec2 (\w+) = vec2\(([^,]+), ([^)]+)\)/, 'const $1 = [$2, $3]')
		.replace(/return vec3\(0\.0\)/, 'return [0, 0, 0]')
		.replace(/return vec3\((.*?)\);/, 'return [$1];')
		.replace(/float (\w+)\(float (\w+), float (\w+)\)/, 'function $1($2, $3)')
		.replace(/vec3 (\w+)\(vec2 at\)/, 'function $1(at)')
		.replace(/float (\w+) =/g, 'const $1 =')
		.replace(/\.x/g, '[0]')
		.replace(/\.y/g, '[1]');
	const words = `const { sin, exp, abs, min, max } = Math; const clamp = (v, a, b) => min(max(v, a), b);
		const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
		const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };`;
	return new Function('x', 'z', 'uTime', `${words}\n${body}\nreturn eisbachWave([x, z]);`) as never;
}

test('the wave a surfer stands on is the wave one sees', () => {
	const drawn = drawnWave();
	const told = { lift: 0, foam: 0, speed: 0 };
	for (let i = 0; i < 400; i++) {
		const [x, z] = [WAVE.at[0] - 5.5 + (i % 12), WAVE.at[1] + 9 - i * 0.055];
		waveAt(x, z, i * 0.37, told);
		const [lift, foam] = drawn(x, z, i * 0.37);
		expect(lift).toBeCloseTo(told.lift, 2);
		expect(foam).toBeCloseTo(told.foam, 2);
	}
});

test('the wave is smooth in its middle and breaks on its shoulders', () => {
	const at = (across: number, far: number) => {
		const out = { lift: 0, foam: 0, speed: 0 };
		const [dx, dz] = WAVE.down;
		waveAt(WAVE.at[0] + dx * far - dz * across, WAVE.at[1] + dz * far + dx * across, 5, out);
		return out.foam;
	};
	expect(at(0, -0.6)).toBe(0);
	expect(at(5, -0.6)).toBeGreaterThan(0.5);
	expect(at(0, 2.5)).toBeGreaterThan(0.8);
	expect(at(0, 12)).toBeLessThan(0.35);
});

test('as much of the lace is foam as a shader asks for', () => {
	const foam = lace(256);
	for (const share of [0.1, 0.4, 0.8]) {
		const white = foam.filter((v) => v > 255 * (1 - share)).length / foam.length;
		expect(Math.abs(white - share)).toBeLessThan(0.02);
	}
});

test('a lake of its own answers for its own places and for no other', () => {
	const lake = { ...still(), level: -7 };
	const guest = { holds: (x: number) => x > 1400, waterAt: () => lake };
	const both = shared(answers(sheet, tide, wakes), [guest]);
	expect(both(1480, -2470, 0, still())?.level).toBe(-7);
	expect(both(WAVE.at[0], WAVE.at[1], 0, still())!.level).toBeLessThan(-9);
	expect(both(0, 0, 0, still())).toBeNull();
	// The Eisbach's walls step aside for a guest as well; the ones around it stay.
	const free = (_: number, z: number) => z > -671 || z < -729;
	const walls = wallsOf(sheet, free).getAttribute('position');
	expect(walls.count).toBeGreaterThan(5000);
	for (let i = 0; i < walls.count; i++)
		expect(Math.abs(walls.getX(i) - 911) < 12 && Math.abs(walls.getZ(i) + 700) < 27).toBe(false);
});

test('the river meets the water of the wave at its own height, above it and below', () => {
	// engine/eisbach/plan.ts, from photographs: -11.91 where it begins, -12.27 where it ends.
	expect(Math.abs(waterAt(911, -669, 0, still())!.level + 11.91)).toBeLessThan(0.1);
	expect(Math.abs(waterAt(911, -731, 0, still())!.level + 12.27)).toBeLessThan(0.1);
});

test('the piers of the Praterwehr stand in the river as walls, and the water runs between', () => {
	for (const [x, z] of [
		[1064, 77.7],
		[1070, 83.5],
		[1076, 88.5]
	] as const) {
		expect(sheet.read(x, z)).toBe(true);
		expect(-sheet.here.bed).toBeGreaterThan(0.1);
		expect(Math.hypot(sheet.here.flowX, sheet.here.flowZ)).toBeGreaterThan(0.4);
	}
});

test('what the bake packs comes back within half a step', () => {
	const values = Float32Array.from({ length: 5000 }, (_, i) => Math.sin(i / 9) * 7 - 3);
	const back = unsqueeze(squeeze(values, 200), 200);
	expect(Math.max(...values.map((v, i) => Math.abs(v - back[i]!)))).toBeLessThan(0.0026);
});

test('stones, driftwood and willows stand in or beside the Isar; walls face the water', () => {
	const props = propsOn(sheet);
	expect(props.length).toBeGreaterThan(500);
	for (const p of props) if (p.kind === 'willow') expect(waterAt(p.x, p.z, 0)).toBeNull();
	const walls = wallsOf(sheet);
	const [pos, nor] = [walls.getAttribute('position'), walls.getAttribute('normal')];
	let [facing, all] = [0, 0];
	for (let i = 0; i < pos.count; i += 4) {
		const side = (s: number) =>
			sheet.read(pos.getX(i) + nor.getX(i) * s, pos.getZ(i) + nor.getZ(i) * s)
				? sheet.here.edge
				: -12;
		all++;
		if (side(0.6) > side(-0.6)) facing++;
	}
	expect(facing / all).toBeGreaterThan(0.95);
});

test('the file and the card carry no more than their share', async () => {
	expect(Bun.file(new URL('../assets/water.bin', import.meta.url)).size).toBeLessThan(2_000_000);
	expect(sheet.tiles.length).toBeLessThan(2048);
});
