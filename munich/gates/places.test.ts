// The beer garden at the Chinese Tower and the hill of the Monopteros: places to sit that really
// are free, ways that lie on the ground, and a cost that a phone can bear.
import { expect, test } from 'bun:test';
import {
	type BufferGeometry,
	type InstancedMesh,
	Mesh,
	type Object3D,
	PerspectiveCamera
} from 'three';
import type { Arrays } from '../city/pack';
import { overlaps } from '../bake/clip';
import { place, TABLE } from '../engine/lake/seehaus/plan';
import { heightField, type HeightMeta } from '../city/height';
import { drawn } from '../engine/ground/facets';
import type { Frame } from '../engine/part';
import { openFloors } from '../engine/places/floors';
import { Brass } from '../engine/places/garden/brass';
import { Carousel } from '../engine/places/garden/carousel';
import { Furniture } from '../engine/places/garden/furniture';
import { Floor, LIFT } from '../engine/places/garden/ground';
import { BAND, STAGE } from '../engine/places/garden/guests';
import { Huts } from '../engine/places/garden/huts';
import { SEATS_PER_TABLE, seatsAt, tablesAt, thick, trunksOf } from '../engine/places/garden/plan';
import { lampsAt } from '../engine/places/garden/lamps';
import { BLOCK, Paths, stairsOf } from '../engine/places/hill/paths';
import { fall, hillNow, onTheHill } from '../engine/places/hill/sitters';
import { MOVE } from '../engine/places/moves';
import { bodiesHere } from '../engine/places/replaced';
import {
	CAROUSEL,
	CLIMBS,
	GRAVEL,
	HUTS,
	inside,
	onGravel,
	toClimb,
	toHut,
	toLine,
	TOWER,
	trodden,
	WAYS
} from '../engine/places/site';
import { TIERS } from '../engine/riverside/houses/turm';
import { HILL, hillAt, hillShape } from '../engine/riverside/hill';
import { readOutlines } from '../city/outlines';
import { asset } from './read';

const props = asset('props').arrays as Arrays;
const trunks = trunksOf(props);
const tables = tablesAt(trunks);
const seats = seatsAt(tables);

test('the garden has its seven thousand seats', () => {
	const all = tables.length * SEATS_PER_TABLE;
	expect(all).toBeGreaterThan(6300);
	expect(all).toBeLessThan(7700);
	expect(seats.length).toBeGreaterThan(700);
	expect(seats.length).toBeLessThan(1900);
});

test('no table stands in a trunk, a hut, the tower or a way', () => {
	for (const t of tables)
		for (const along of [-1.1, 0, 1.1])
			for (const across of [-0.7, 0, 0.7]) {
				const [x, z] = place(t, along, across);
				expect(Math.hypot(x - TOWER.x, z - TOWER.z)).toBeGreaterThan(TOWER.r + 1);
				for (const h of HUTS) expect(toHut(h, x, z)).toBeGreaterThan(2);
				for (const { line, wide } of WAYS) expect(toLine(line, x, z)).toBeGreaterThan(wide / 2);
				for (const k of trunks) {
					const off = Math.hypot(k.x - x, k.z - z);
					if (off < 1) expect(off).toBeGreaterThan(thick(k) + 0.05);
				}
				expect(onGravel(x, z)).toBeGreaterThan(0);
			}
});

test('nobody has to climb over the next table', () => {
	for (let i = 0; i < tables.length; i++)
		for (let j = i + 1; j < tables.length; j++) {
			const [a, b] = [tables[i]!, tables[j]!];
			const [dx, dz] = [a.x - b.x, a.z - b.z];
			if (Math.abs(dx) > 2.6 || Math.abs(dz) > 2.6) continue;
			const [c, s] = [Math.cos(a.turn), Math.sin(a.turn)];
			const [along, across] = [Math.abs(dx * c + dz * s), Math.abs(-dx * s + dz * c)];
			expect(along > TABLE.long - 0.01 || across > 2 * TABLE.bench + 0.3, `${a.x} ${a.z}`).toBe(
				true
			);
		}
});

test('the meadow stops where the gravel and the steps begin', () => {
	expect(trodden(TOWER.x + 12, TOWER.z)).toBe(true);
	expect(trodden(CAROUSEL.x - 9, CAROUSEL.z + 6)).toBe(true);
	expect(trodden(1180, -1750)).toBe(false);
	expect(trodden(1160, -1372.1)).toBe(true);
	expect(trodden(1120, -1405)).toBe(false);
	expect(inside(GRAVEL, 1262, -1700)).toBe(true);
});

test('each step of the stairs up the hill is one a foot can take', () => {
	for (const climb of CLIMBS.filter((c) => c.steps)) {
		const stairs = stairsOf(climb, hillAt);
		const { 0: foot, [climb.line.length - 1]: head } = climb.line;
		// Stone wherever it is steep: most of the climb is made on steps.
		const climbed = Math.abs(hillAt(...head!) - hillAt(...foot!));
		expect(stairs.length * 0.155).toBeGreaterThan(climbed * 0.4);
		for (const [i, s] of stairs.entries()) {
			expect(Math.abs(s.y - hillAt(s.x, s.z))).toBeLessThan(0.02);
			// Higher ground lies ahead of whoever stands before a step.
			expect(hillAt(s.x + s.dx, s.z + s.dz)).toBeGreaterThan(s.y - 0.02);
			const next = stairs[i + 1];
			if (next && Math.hypot(next.x - s.x, next.z - s.z) < 1.2)
				expect(next.y - s.y).toBeLessThan(0.21);
		}
	}
});

test('no step of the hill hangs in the air or sinks into the slope at one end', () => {
	for (const climb of CLIMBS)
		for (const s of stairsOf(climb, hillAt))
			for (const side of [-1, 1]) {
				const off = side * BLOCK.half(s);
				const ground = hillAt(s.x - s.dz * off, s.z + s.dx * off);
				expect(Math.abs(ground - s.y), `${s.x} ${s.z}`).toBeLessThan(0.1);
			}
});

test('the drawn hill lies under its ways: neither gravel nor grass is pierced by it', () => {
	const g = hillShape(() => 0);
	const at = g.getAttribute('position');
	const index = g.index!;
	expect(index.count / 3).toBeLessThan(16_000);
	let most = 0;
	for (let i = 0; i < index.count; i += 3) {
		const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
		const mean = (get: (n: number) => number) => (get(a) + get(b) + get(c)) / 3;
		const [x, z] = [mean((n) => at.getX(n)), mean((n) => at.getZ(n))];
		if (toClimb(x, z) < 0.1) most = Math.max(most, mean((n) => at.getY(n)) - hillAt(x, z));
	}
	expect(most).toBeLessThan(0.05);
});

test('nobody in the garden has to eat in the dark', () => {
	const { lamps } = lampsAt(trunks, tables, () => 0);
	expect(lamps.length).toBeLessThan(120);
	for (const t of tables)
		expect(Math.min(...lamps.map((l) => Math.hypot(l.x - t.x, l.z - t.z)))).toBeLessThan(10);
	// The tower has lamps of its own, and no post stands on a bench.
	const near = lamps.filter((l) => Math.hypot(l.x - TOWER.x, l.z - TOWER.z) < TOWER.r);
	expect(near.length).toBeGreaterThan(5);
	for (const l of lamps.filter(({ on }) => on === 'post'))
		for (const t of tables) {
			const [dx, dz] = [l.x - t.x, l.z - t.z];
			const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
			const [along, across] = [Math.abs(dx * c + dz * s), Math.abs(-dx * s + dz * c)];
			expect(along > TABLE.long / 2 + 0.1 || across > TABLE.bench + 0.2).toBe(true);
		}
});

test('no step before the lamps forgets what share of the light a surface has kept', async () => {
	const engine = new URL('../engine/', import.meta.url);
	for (const path of ['sky/haze.ts', 'guest/swim/look/lens.ts', 'render/compose.ts']) {
		const text = await Bun.file(new URL(path, engine)).text();
		const written = [...text.matchAll(/gl_FragColor = vec4\((.*)\);/g)].map(([, what]) => what!);
		expect(written.length).toBeGreaterThan(0);
		expect([path, written.filter((what) => /, 1(\.0)?$/.test(what))]).toEqual([path, []]);
	}
});

test('garden, yards, lake and bridge all light people with the one soft light step', async () => {
	const own = await Bun.file(new URL('../engine/people/lamplight.ts', import.meta.url)).text();
	expect(own).toContain('vec4 turned = facesAt(');
	const engine = new URL('../engine/', import.meta.url).pathname;
	const users: string[] = [];
	for (const path of new Bun.Glob('**/*.ts').scanSync(engine)) {
		const text = await Bun.file(engine + path).text();
		if (!text.includes('new LampLight(')) continue;
		users.push(path);
		// Whoever rewrites the shader's text loses the next change to it without noticing.
		expect([path, /fragmentShader\s*=[^=]/.test(text)]).toEqual([path, false]);
	}
	expect(users.length).toBeGreaterThan(4);
});

test('people on the slope sit each in their own way', () => {
	const slope = onTheHill().people.filter(
		(p) => fall(p.x, p.z).steep > 0.16 && Math.hypot(p.x - HILL.at[0], p.z - HILL.at[1]) > 10
	);
	const share = (doing: string) => slope.filter((p) => p.doing === doing).length / slope.length;
	expect(slope.length).toBeGreaterThan(80);
	for (const doing of [MOVE.slope, MOVE.lean, MOVE.knees]) {
		expect(share(doing)).toBeGreaterThan(0.12);
		expect(share(doing)).toBeLessThan(0.45);
	}
	// Nobody sits in anybody's lap.
	slope.forEach((p, i) => {
		for (const q of slope.slice(i + 1))
			expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.4);
	});
});

test('people sit on the grass of the hill, not on its ways, and go home in the rain', () => {
	const { people, rugs } = onTheHill();
	const onGrass = people.filter((p) => Math.hypot(p.x - HILL.at[0], p.z - HILL.at[1]) > 10);
	expect(onGrass.length).toBeGreaterThan(120);
	for (const p of onGrass) expect(toClimb(p.x, p.z)).toBeGreaterThan(0.4);
	expect(rugs.length).toBeGreaterThan(8);
	const air = { hour: 19.5, season: 'summer', rain: 0, wet: 0 };
	expect(hillNow(air)).toBeGreaterThan(0.9);
	expect(hillNow({ ...air, rain: 0.6, wet: 1 })).toBe(0);
	expect(hillNow({ ...air, season: 'winter' })).toBeLessThan(0.05);
});

test('the band sits on the first floor behind its railing', () => {
	const first = TIERS[1]!;
	expect(STAGE).toBeCloseTo(first.floor, 1);
	expect(BAND.length).toBeGreaterThanOrEqual(8);
	for (const { x, z } of BAND) {
		const far = Math.hypot(x - TOWER.x, z - TOWER.z);
		expect(far).toBeLessThan(first.posts * Math.cos(Math.PI / 12) - 0.5);
		expect(far).toBeGreaterThan(1.8);
	}
});

test('the plain bodies of the map give way to the huts and the carousel', () => {
	const outlines = readOutlines(asset('buildings').arrays as Arrays);
	expect(bodiesHere(outlines).size).toBeGreaterThanOrEqual(6);
});

const corners = (g: BufferGeometry) => g.index?.count ?? g.getAttribute('position').count;
function cost(root: Object3D): { calls: number; triangles: number } {
	let [calls, triangles] = [0, 0];
	root.traverse((o) => {
		if (!(o instanceof Mesh) || !o.visible) return;
		const times = (o as unknown as InstancedMesh).isInstancedMesh ? o.count : 1;
		if (!times) return;
		calls++;
		triangles += (corners(o.geometry as BufferGeometry) / 3) * times;
	});
	return { calls, triangles };
}

test('a phone can carry the garden: few calls, few triangles', () => {
	const camera = new PerspectiveCamera();
	camera.position.set(1262, 1.7, -1708);
	const furniture = new Furniture(tables, () => 0);
	furniture.update({ camera, air: { season: 'summer' } } as Frame);
	const all = [
		...[furniture, new Floor(() => 0), new Huts(() => 0), new Carousel(() => 0)],
		new Paths(hillAt, onTheHill().rugs)
	].map((p) => cost(p.object));
	const brass = new Brass(() => 0).lots.flatMap((l) => l.meshes).length;
	expect(all.reduce((n, c) => n + c.calls, brass)).toBeLessThan(28);
	expect(all.reduce((n, c) => n + c.triangles, 0)).toBeLessThan(270_000);
});

test('one walks up into the temple and through under the tower', () => {
	const floors = openFloors(hillAt);
	const [x, z] = HILL.at;
	// In from the south-west, between two columns, one step after the other.
	const a = (((14 + 3.5 * 36) * Math.PI) / 180) as number;
	let feet = hillAt(x, z);
	for (let r = 8; r > 1; r -= 0.1) {
		const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
		const floor = floors.floor(px, feet + 0.38, pz);
		if (r > 6.8) expect(floor).toBeNull();
		else expect(floor).not.toBeNull();
		feet = floor ?? feet;
		expect(floors.free(px, feet, pz) ?? true).toBe(true);
	}
	expect(feet).toBeCloseTo(hillAt(x, z) + 1.25, 2);
	const column = (14 * Math.PI) / 180;
	expect(floors.free(x + Math.cos(column) * 4.93, feet, z + Math.sin(column) * 4.93)).toBe(false);
	// The stone with the three names stands in the very middle.
	expect(floors.free(x, feet, z)).toBe(false);
	expect(floors.free(TOWER.x + 4, 0.35, TOWER.z)).toBe(true);
	expect(floors.free(TOWER.x + 0.5, 0.35, TOWER.z)).toBe(false);
	expect(floors.free(TOWER.x + 7.2, 0.35, TOWER.z)).toBe(false);
	expect(floors.free(TOWER.x, 12, TOWER.z)).toBeNull();
});

test('the ground of the city never comes through the gravel', () => {
	const { meta, arrays } = asset<HeightMeta>('terrain');
	const land = heightField(meta, arrays.cm as Int16Array);
	const garden = { minX: 1200, minZ: -1782, maxX: 1332, maxZ: -1625 };
	const seen = drawn(asset('ground').arrays as Arrays, land, (cell) => overlaps(cell, garden));
	let most = 0;
	for (let x = garden.minX; x < garden.maxX; x += 3)
		for (let z = garden.minZ; z < garden.maxZ; z += 3)
			if (onGravel(x, z) > 1) most = Math.max(most, seen(x, z) - land(x, z));
	expect(most).toBeLessThan(LIFT);
});

test('in winter only the tables next to the kitchens stay out', () => {
	const furniture = new Furniture(tables, () => 0);
	const camera = new PerspectiveCamera();
	camera.position.set(1262, 1.7, -1690);
	const out = (season: string) => {
		furniture.update({ camera, air: { season } } as Frame);
		return furniture.lots[0]!.meshes.reduce((n, m) => n + m.count, 0);
	};
	expect(out('summer')).toBe(tables.length);
	expect(out('winter')).toBeGreaterThan(20);
	expect(out('winter')).toBeLessThan(tables.length / 5);
});
