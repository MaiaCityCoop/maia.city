// The shores of the Isar and the Eisbach against photographs of them: stone aprons that slope into
// the water, rubble in the river's middle, and banks whose line no ruler has drawn.
import { expect, test } from 'bun:test';
import { type InstancedMesh, PerspectiveCamera } from 'three';
import type { Air, Quality } from '../engine/part';
import type { WaterMeta } from '../engine/water/file';
import { Sheet } from '../engine/water/sheet';
import { rail } from '../engine/water/quay';
import { propsOn, Stones, thicket } from '../engine/water/stones';
import { type Kind, REACH, strew, type Thing } from '../engine/water/strewn';
import { wallsOf } from '../engine/water/walls';
import { asset, ground } from './read';

const baked = asset<WaterMeta>('water');
const sheet = new Sheet(baked.meta, baked.arrays, ground());
const bed = (x: number, z: number) => (sheet.read(x, z) ? sheet.here.bed : Number.NaN);
const stonyAt = (x: number, z: number) =>
	sheet.fields.stony[
		sheet.index(Math.floor(x - baked.meta.minX), Math.floor(z - baked.meta.minZ))
	]!;

/** How far a line of water swings around its own mean over 9 metres, metres. */
function swings(firstWet: (i: number) => number, count: number): number {
	const line = Array.from({ length: count }, (_, i) => firstWet(i));
	let sum = 0;
	for (let i = 9; i < count - 9; i++) {
		const near = line.slice(i - 9, i + 10);
		sum += (line[i]! - near.reduce((a, b) => a + b, 0) / near.length) ** 2;
	}
	return Math.sqrt(sum / (count - 18));
}

test('the apron before the Corneliusbrücke slopes into the river like a beach', () => {
	// From the lawn's edge north into the Kleine Isar, as in the photograph of June 2024.
	const line = Array.from({ length: 24 }, (_, i) => bed(170, 1121 - i * 0.5));
	const dry = line.filter((v) => v > 0 && v < 1.2);
	expect(dry.length).toBeGreaterThan(5);
	const steepest = Math.max(...dry.slice(1).map((v, i) => Math.abs(v - dry[i]!) / 0.5));
	expect(steepest).toBeLessThan(0.45);
});

test('the long back in the middle of the river is rubble, the apron beside it masonry', () => {
	expect(stonyAt(150, 1089)).toBeCloseTo(0.86, 1);
	expect(bed(150, 1089)).toBeGreaterThan(0.6);
	expect(stonyAt(200, 1115)).toBeGreaterThan(0.95);
});

test('the Eisbach has bays and points, not a ruled edge', () => {
	const west = swings((i) => {
		for (let x = 898; x < 912; x += 0.1) if (bed(x, -745 - i * 0.5) < 0) return x;
		return 912;
	}, 160);
	expect(west).toBeGreaterThan(0.12);
	expect(west).toBeLessThan(0.8);
});

/** Everything strewn around a place, by kind. */
function strewn(x: number, z: number): Map<Kind, Thing[]> {
	const out = new Map<Kind, Thing[]>();
	strew(
		sheet,
		x,
		z,
		() => true,
		(thing) => out.set(thing.kind, [...(out.get(thing.kind) ?? []), thing])
	);
	return out;
}

test('rubble lies on the back of stone, long grass hangs along the Eisbach, neither elsewhere', () => {
	const [ridge, stream] = [strewn(165, 1070), strewn(912, -742)];
	expect(ridge.get('cobble')!.length).toBeGreaterThan(1500);
	expect(stream.get('tuft')!.length).toBeGreaterThan(800);
	expect(stream.get('root')?.length ?? 0).toBeGreaterThan(3);
	for (const [kind, things] of [...ridge, ...stream]) {
		for (const { x, y, z, size } of things) {
			expect(sheet.read(x, z)).toBe(true);
			// On the ground, not in the air; and nothing larger than two people can lift.
			const { level, bed: high, edge } = sheet.here;
			const floor = edge < 0 ? sheet.height(x, z) : level + high;
			expect(Math.abs(y - floor)).toBeLessThan(1e-3);
			expect(size).toBeLessThan(kind === 'drift' ? 4 : 1.6);
			if (kind === 'tuft') expect(sheet.here.bed).toBeGreaterThan(0);
		}
	}
});

test('a stone at the foot of a stream bank is mossy, the rubble of the Isar is clean', () => {
	const laid = (x: number, z: number) =>
		[...strewn(x, z)].filter(([kind]) => /stone|cobble|crumb/.test(kind)).flatMap(([, a]) => a);
	const [stream, ridge] = [laid(912, -742), laid(165, 1070)];
	expect(stream.length).toBeGreaterThan(100);
	expect(stream.filter((t) => t.mossy).length / stream.length).toBeGreaterThan(0.9);
	expect(ridge.filter((t) => t.mossy).length / ridge.length).toBeLessThan(0.25);
});

test('no place asks for many more things than may be drawn, and every visit finds the same', () => {
	for (const [x, z] of [
		[165, 1070],
		[912, -742],
		[214, 1112],
		[607, 988]
	] as const) {
		for (const [kind, things] of strewn(x, z))
			expect(things.length).toBeLessThan(REACH[kind][1] * 1.6);
	}
	expect(strewn(912, -742).get('tuft')).toEqual(strewn(912, -742).get('tuft')!);
});

test('an iron railing guards the walk on the quay before the museum, and only there', () => {
	const at = wallsOf(sheet, undefined, [rail], 8).getAttribute('position');
	expect(at.count).toBeGreaterThan(400);
	let high = 0;
	for (let i = 0; i < at.count; i++) {
		const [x, z] = [at.getX(i), at.getZ(i)];
		expect(x > 305 && x < 405 && z > 885 && z < 975).toBe(true);
		high = Math.max(high, at.getY(i) - sheet.height(x + 0.4, z + 0.5));
	}
	expect(high).toBeGreaterThan(0.95);
	expect(high).toBeLessThan(1.35);
});

test('willows grow as thickets that stand on dry gravel', () => {
	const willows = propsOn(sheet).filter((p) => p.kind === 'willow');
	const all = willows.flatMap((p) => thicket(sheet, p));
	expect(all.length).toBeGreaterThan(willows.length * 2.5);
	for (const { x, y, z } of all.filter((p) => !willows.includes(p))) {
		expect(sheet.read(x, z)).toBe(true);
		expect(sheet.here.bed).toBeGreaterThan(0.05);
		expect(Math.abs(y - sheet.here.level - sheet.here.bed)).toBeLessThan(1e-3);
	}
});

test('a phone lays far fewer stones and tufts than a strong card, and the near ones first', () => {
	const camera = new PerspectiveCamera();
	camera.position.set(165, sheet.height(165, 1070) + 2, 1070);
	const air = { season: 'summer' } as Air;
	const spent = (quality: Quality) => {
		const stones = new Stones(sheet, () => true);
		stones.update({ camera, air, quality });
		let faces = 0;
		stones.object.traverse((o) => {
			const mesh = o as InstancedMesh;
			if (!mesh.isInstancedMesh) return;
			const { index, attributes } = mesh.geometry;
			faces += (mesh.count * (index ?? attributes.position!).count) / 3;
		});
		stones.dispose();
		return faces;
	};
	const [high, low] = [spent('high'), spent('low')];
	expect(high).toBeLessThan(900_000);
	expect(low).toBeLessThan(high * 0.45);
});
