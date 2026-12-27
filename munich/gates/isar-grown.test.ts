// What grows by the southern Isar and where it meets the water: no strip of the map's own river
// between lawn and bank, grass and scrub up to the trunks of the islands instead of bare litter,
// willows by the water, and room for a walker under the arches of the Wittelsbacherbrücke.
import { Waiting } from '../engine/isar/north';
import { beforeAll, expect, test } from 'bun:test';
import { Object3D, Vector3 } from 'three';
import { BANKED, type HeightAt } from '../city/height';
import type { Arrays } from '../city/pack';
import { placeAt } from '../engine/isar/course';
import { Floor } from '../engine/isar/floor';
import { southGreen } from '../engine/isar/green';
import { southGround } from '../engine/isar/lawn/open';
import type { Site } from '../engine/isar/lawn/plan';
import { sowing } from '../engine/isar/lawn/wood';
import { shoreNow } from '../engine/isar/shore';
import { besidePaths, trunksOf } from '../engine/isar/trunks';
import { Near, waysOf } from '../engine/isar/ways';
import { bare, type GreenAt, nothing, REACH } from '../engine/meadow/contract';
import type { Baked } from '../engine/parts';
import { deckOf, Laid, onMapAt } from '../engine/riverside/decks';
import { Sheet, turfOf } from '../engine/water/sheet';
import { GAMES } from '../modules/list';
import { asset, ground } from './read';

let height: HeightAt;
let site: Site;
let baked: Baked;

beforeAll(() => {
	height = ground();
	const water = asset<ConstructorParameters<typeof Sheet>[0]>('water');
	new Sheet(water.meta, water.arrays, height);
	const { sheet, rims } = shoreNow()!;
	const [land, streets, props] = ['ground', 'streets', 'props'].map((name) => asset(name));
	baked = { ground: land, streets, props } as unknown as Baked;
	baked.ground = southGround(baked.ground);
	const floor = new Floor(baked.ground.arrays, height);
	floor.sheet = sheet;
	const ways = waysOf(streets as Baked['streets']);
	const trunk = trunksOf(besidePaths(baked.props.arrays, baked.streets));
	site = { floor, rims, near: new Near(ways), ways, trunk };
}, 120_000);

test('no strip of the map river shows between the lawn and the bank', () => {
	const strips: string[] = [];
	for (const side of [1, -1])
		for (let s = 12; s < 1850; s += 6) {
			let strip = 0;
			for (let v = 14; v < 70; v += 0.15) {
				const [x, z] = placeAt(s, side * v);
				const map = site.floor.kind(x, z);
				if ((map === 'river' || map === 'foam') && !site.floor.river(x, z)) strip += 0.15;
			}
			if (strip > 0.3) strips.push(`${s} ${side > 0 ? 'right' : 'left'}: ${strip.toFixed(1)} m`);
		}
	expect(strips).toEqual([]);
});

test('the turf lies on the lawn it runs into', () => {
	const { sheet } = shoreNow()!;
	expect(turfOf(3, 1)).toBeGreaterThan(0.4);
	expect(turfOf(0.5, 1)).toBe(0);
	expect(turfOf(3, 0.3)).toBe(0);
	let [all, off] = [0, 0];
	for (const side of [1, -1])
		for (let s = 60; s < 1850; s += 4)
			for (let v = 60; v > 14; v -= 0.2) {
				const [x, z] = placeAt(s, side * v);
				if (!site.floor.river(x, z)) continue;
				if (sheet.bankOf(x, z) > 1.1) {
					all++;
					if (Math.abs(site.floor.at(x, z) - height(x, z)) > 0.16) off++;
				}
				break;
			}
	expect(all).toBeGreaterThan(400);
	expect(off / all).toBeLessThan(0.05);
});

test('grass and scrub go up to the trunks of the old willow island', () => {
	const plain: GreenAt = (_x, _z, out) => Object.assign(bare(out), { edge: REACH, shade: 0.9 });
	const green = southGreen(plain, baked.streets);
	const { herb, bush } = sowing(site, baked.props.arrays as Arrays);
	const here = nothing();
	let [all, herbs, willows] = [0, 0, 0];
	for (let s = 1200; s < 1244; s += 1.5)
		for (let v = 2; v < 17; v += 1.5) {
			const [x, z] = placeAt(s, v);
			if (site.floor.river(x, z)) continue;
			all++;
			expect(site.floor.kind(x, z)).toBe('grass');
			expect(green(x, z, here).bank).toBeGreaterThan(0.6);
			expect(here.mow).toBeNull();
			const luck = (k: number) => Math.abs(Math.sin(s * 12.9 + v * 78.2 + k * 37.7) * 43758.5) % 1;
			if (herb(x, z, luck)) herbs++;
			if (bush(x, z, luck)?.ivy === 2) willows++;
		}
	expect(all).toBeGreaterThan(100);
	expect(herbs / all).toBeGreaterThan(0.25);
	expect(willows / all).toBeGreaterThan(0.08);
});

test('the ground lies on the bank heaped up for the bridge', () => {
	const raw = asset('ground').arrays as Arrays;
	const more =
		(baked.ground.arrays.index as Uint32Array).length - (raw.index as Uint32Array).length;
	expect(more / 3).toBeLessThan(25_000);
	let [all, off] = [0, 0];
	for (const it of BANKED)
		for (let a = 0; a < 6.28; a += 0.1)
			for (let r = 2; r < it.reach + 20; r += 2.3) {
				const [x, z] = [it.x + Math.cos(a) * r, it.z + Math.sin(a) * r];
				const kind = site.floor.kind(x, z);
				if (site.floor.river(x, z) || !kind || ['river', 'foam'].includes(kind)) continue;
				all++;
				if (Math.abs(site.floor.at(x, z) - height(x, z)) > 0.14) off++;
			}
	expect(all).toBeGreaterThan(1000);
	expect(off / all).toBeLessThan(0.01);
});

test('one walks upright under both arches of the Wittelsbacherbrücke', () => {
	const deck = deckOf('Wittelsbacherbrücke');
	const laid = new Laid(deck, height);
	const { sheet } = shoreNow()!;
	for (const s of [24, 38, 58, 64]) {
		const [x, z] = onMapAt(deck, s, 0);
		expect(sheet.read(x, z)).toBe(true);
		// Under the crown: the deck less a metre of stone and street.
		expect(laid.level(s, 0) - 1.2 - sheet.here.level).toBeGreaterThan(3.2);
	}
});

test('no leaves come through the floor of a game on the bank, and beds run on beside it', () => {
	const { herb, bush } = sowing(site, baked.props.arrays as Arrays);
	const { at, bare = 0 } = GAMES.find(({ name }) => name === 'giant-chess')!.place;
	const grown = (from: number, to: number) => {
		let n = 0;
		for (let r = from; r <= to; r += 0.3)
			for (let a = 0; a < 6.28; a += 0.3 / Math.max(r, 0.3)) {
				const [x, z] = [at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)];
				if (herb(x, z, () => 0) || bush(x, z, () => 0)) n++;
			}
		return n;
	};
	expect(grown(0, Math.max(bare, 3))).toBe(0);
	expect(grown(Math.max(bare, 3) + 0.4, 7)).toBeGreaterThan(0);
});

test('the northern walk is built for whoever comes, given back when they have gone, and built again', () => {
	const [made, gone]: string[][] = [[], []];
	const plan = (name: string) =>
		function* () {
			made!.push(name);
			yield;
			return { object: new Object3D(), update() {}, dispose: () => void gone!.push(name) };
		};
	const walk = new Waiting('map', [plan('ground'), plan('trees')]);
	const [HERE, FAR] = [new Vector3(700, 2, 700), new Vector3(-2500, 2, 700)];
	let time = 0;
	const stay = (position: Vector3, seconds: number) => {
		for (let t = 0; t < seconds; t += 0.5)
			walk.update({ camera: { position }, above: 2, dt: 0.5, time: (time += 0.5) } as never);
		return walk.object.children.length;
	};
	expect([stay(FAR, 60), made]).toEqual([0, []]);
	expect([stay(HERE, 10), gone]).toEqual([2, []]);
	// Whoever only turns the corner finds it still there.
	expect(stay(FAR, 10)).toBe(2);
	expect([stay(HERE, 5), made]).toEqual([2, ['ground', 'trees']]);
	expect([stay(FAR, 30), gone]).toEqual([0, ['ground', 'trees']]);
	expect([stay(HERE, 10), made!.length]).toEqual([2, 4]);
});
