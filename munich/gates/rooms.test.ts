// The rooms one can walk into, against the building on the map, a walker who tries to get through
// walls, the real sun, and the share of the frame a room may cost.
import { expect, test } from 'bun:test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import {
	InstancedMesh,
	Matrix4,
	Mesh,
	type MeshStandardMaterial,
	PerspectiveCamera,
	Scene,
	type Texture,
	Vector3
} from 'three';
import { unpack } from '../city/pack';
import { Walls, within } from '../city/outlines';
import { bakeRoom, type Care } from '../bake/rooms/bake';
import { airFor } from '../engine/air';
import { openPassages } from '../engine/landmarks/passages';
import { type Room, ROOMS, type V2, type V3 } from '../engine/rooms/contract';
import { Hall } from '../engine/rooms/hall';
import { LIST } from '../engine/rooms/list';
import { READY } from '../engine/rooms/ready';
import { beside } from '../engine/rooms/shelf';
import { inSight } from '../engine/rooms/sight';
import { Stand } from '../engine/rooms/stand';
import type { LightMeta } from '../engine/rooms/store';
import { sunShares, SUNS, towards } from '../engine/rooms/suns';
import { room as plain } from '../engine/rooms/test';
import { OpenWalls } from '../engine/rooms/walls';
import { Light } from '../engine/sky/light';
import { DAY, sunAt } from '../engine/sun';
import { move, type View } from '../engine/zoom';
import type { Season, Weather } from '../film/types';
import { ground, outlines } from './read';

const ROOT = new URL('../', import.meta.url).pathname;
const height = ground();
const file = (name: string) => `${ROOT}assets/room-${name}.bin`;

const ROUGH: Care = { points: 24, patches: 16, windows: 6, bounces: 6, spots: 3 };
const { bytes } = bakeRoom(plain, () => 0, ROUGH);
const open = (packed: Uint8Array) =>
	unpack<LightMeta>(new Uint8Array(Bun.gunzipSync(new Uint8Array(packed))).buffer as ArrayBuffer);
const lit = new Hall(plain, () => 0);
lit.lit(open(bytes));
const light = new Light(new Scene());
light.clouded = () => true;
/** Mean light where people stand, and the mixed light itself. */
function keyAt(hour: number, season: Season = 'summer', weather: Weather = 'clear'): number {
	const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
	light.set(air);
	lit.shine(light, air, 0);
	return lit.light!.key;
}

const metres = (ring: readonly V2[]) =>
	ring.flatMap((a, i) => {
		const b = ring[(i + 1) % ring.length]!;
		const n = Math.max(Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])), 1);
		return Array.from(
			{ length: n },
			(_, k): V2 => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
		);
	});

test('rooms: every room lies inside its building on the map', () => {
	const { list } = outlines();
	const wrong: string[] = [];
	for (const room of LIST) {
		const stand = new Stand(room, height);
		for (const p of metres(room.outline)) {
			const [x, z] = stand.city(...p);
			if (!list.some((o) => within(o.ring, x, z)))
				wrong.push(`${room.name}: ${p.map((v) => v.toFixed(1))} lies outside`);
		}
	}
	expect(wrong).toEqual([]);
});

test('rooms: one walks in from the street through the main door, and out again', () => {
	const wrong: string[] = [];
	const { list } = outlines();
	openPassages(list);
	for (const room of LIST) {
		const stand = new Stand(room, height);
		const walls = new OpenWalls(list, { free: (x, z) => stand.free(...stand.local(x, z)) });
		const [door] = room.doors;
		for (let z = door!.porch + 1; z > -door!.deep - 1; z -= 0.2)
			if (walls.blocks(...stand.city(0, z)))
				wrong.push(`${room.name}: shut ${z.toFixed(1)} m before`);
		if (new Walls(list).blocks(...stand.city(0, -2)) === false)
			wrong.push(`${room.name}: the map has no building behind the door`);
	}
	expect(wrong).toEqual([]);
});

test('rooms: nobody walks through a pillar, a bench or a wall', () => {
	const stand = new Stand(plain, () => 0);
	const walls = new OpenWalls([], {
		free: (x, z) => stand.free(...stand.local(x, z)) ?? false
	});
	let seed = 7;
	const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const wrong = new Set<string>();
	for (let walker = 0; walker < 60; walker++) {
		const [x, z] = stand.city(0.2, -2);
		let view: View = { x, z, zoom: 0, yaw: dice() * 7, tilt: 0 };
		for (let i = 0; i < 1500; i++) {
			if (dice() < 0.04) view = { ...view, yaw: dice() * 7 };
			view = move(view, 1, 0, 1 / 30, true, walls);
			const [a, b] = stand.local(view.x, view.z);
			for (const { at, r } of plain.pillars!)
				if (Math.hypot(a - at[0], b - at[1]) < r + 0.2) wrong.add(`in a pillar at ${at}`);
			if (plain.blocks!.some((ring) => within(ring, a, b))) wrong.add('in a bench');
			if (stand.floor(a, b) === null && b < -0.1) wrong.add(`through a wall at ${a}, ${b}`);
		}
	}
	expect([...wrong]).toEqual([]);
});

test('rooms: the city rests as soon as the door is at your back, and not before', () => {
	const stand = new Stand(plain, () => 0);
	const camera = new PerspectiveCamera(65, 16 / 9, 0.3, 9000);
	const sees = (eye: V3, look: V3) => {
		camera.position.set(...eye).applyMatrix4(stand.toCity);
		camera.lookAt(new Vector3(...look).applyMatrix4(stand.toCity));
		camera.updateMatrixWorld();
		const seen = new Matrix4()
			.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
			.multiply(stand.toCity);
		return inSight(plain.doors[0]!, seen);
	};
	expect(sees([0, 1.7, 9], [0, 2, 0])).toBe(true);
	expect(sees([0, 1.7, 0.3], [0, 2, -9])).toBe(true);
	expect(sees([0, 1.7, -8], [0, 2, 0])).toBe(true);
	for (const z of [-0.2, -1.2, -5]) expect(sees([0, 1.7, z], [0, 2, -20])).toBe(false);
	expect(sees([0, 1.7, -8], [8, 2, -8])).toBe(false);
});

test('rooms: the shares of the baked suns sum to one, and each speaks for itself', () => {
	const shares = new Float32Array(SUNS.length);
	for (const season of Object.keys(DAY) as Season[])
		for (let hour = 5; hour < 22; hour += 0.5) {
			sunShares(sunAt(DAY[season], hour).dir, shares);
			expect(shares.reduce((a, b) => a + b)).toBeCloseTo(1, 4);
		}
	SUNS.forEach((sun, i) => {
		sunShares(towards(sun), shares);
		expect(shares.indexOf(Math.max(...shares))).toBe(i);
		expect(shares[i]!).toBeGreaterThan(0.6);
	});
});

test('rooms: light grows with the sun, sinks with the weather, and lamps carry the evening', () => {
	const morning = [4.6, 5.5, 7, 9, 12].map((h) => keyAt(h));
	for (let i = 1; i < morning.length; i++) expect(morning[i]!).toBeGreaterThan(morning[i - 1]!);
	expect(keyAt(12, 'summer', 'storm')).toBeLessThan(keyAt(12, 'summer', 'overcast'));
	// Low sun reaches deeper through windows, so a clear winter noon may well outshine a summer one;
	// under a closed sky the season has to show.
	expect(keyAt(12, 'winter', 'overcast')).toBeLessThan(keyAt(12, 'summer', 'overcast'));
	expect(keyAt(21.9)).toBeGreaterThan(keyAt(3) * 3);
	// No room is brighter than the sky that lights it.
	const { sets } = lit.light!.meta;
	expect(sets.find((s) => s.name === 'sky')!.top).toBeLessThan(1);
	const day = keyAt(12);
	expect(day).toBeGreaterThan(0.002);
	expect(day).toBeLessThan(0.5);
	console.log(`rooms: key at noon ${day.toFixed(4)}, ${(bytes.length / 1024).toFixed(0)} kB`);
});

test('rooms: the same room bakes to the same bytes, and the same hour mixes to the same light', () => {
	const again = bakeRoom(plain, () => 0, ROUGH);
	const [a, b] = [open(bytes), open(again.bytes)];
	expect(
		Buffer.from(a.arrays.light as Uint8Array).equals(Buffer.from(b.arrays.light as Uint8Array))
	).toBe(true);
	keyAt(17);
	const first = Bun.hash(lit.light!.texture.image.data as Uint16Array);
	keyAt(3, 'winter', 'snow');
	expect(Bun.hash(lit.light!.texture.image.data as Uint16Array)).not.toBe(first);
	keyAt(17);
	expect(Bun.hash(lit.light!.texture.image.data as Uint16Array)).toBe(first);
});

/** Width and height in the head of a JPEG or WebP file. */
function sizeOfPicture(name: string, data: Buffer): [number, number] {
	if (data.toString('latin1', 0, 4) === 'RIFF') {
		const kind = data.toString('latin1', 12, 16);
		if (kind === 'VP8X') return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
		if (kind === 'VP8L') {
			const bits = data.readUInt32LE(21);
			return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
		}
		return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
	}
	for (let at = 2; at < data.length; at += 2 + data.readUInt16BE(at + 2)) {
		const mark = data[at + 1]!;
		if (mark >= 0xc0 && mark <= 0xc3) return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)];
	}
	throw new Error(`${name} is neither JPEG nor WebP`);
}

const MAPS = ['map', 'normalMap', 'roughnessMap'] as const;
function cost(room: Room) {
	const hall = new Hall(room, height);
	hall.build();
	let [calls, triangles] = [0, 0];
	const pictures = new Set<Texture>();
	hall.object.traverse((o) => {
		if (!(o instanceof Mesh) || !o.visible) return;
		calls++;
		const { index, attributes } = o.geometry;
		const copies = o instanceof InstancedMesh ? o.count : 1;
		triangles += ((index?.count ?? attributes.position!.count) / 3) * copies;
		for (const map of MAPS) {
			const t = (o.material as MeshStandardMaterial)[map];
			if (t) pictures.add(t);
		}
	});
	// The light, the reflections with their smaller copies, then the pictures with theirs.
	let memory = 26_000 * 3 * 8 + 256 * 256 * 6 * 8 * 3;
	for (const { image } of pictures as Set<Texture<{ width: number; height: number }>>)
		memory += image.width * image.height * 4 * 1.34;
	for (const name of room.pictures ?? []) {
		const [w, h] = sizeOfPicture(
			name,
			readFileSync(`${ROOT}engine/rooms/${room.name}/pictures/${name}`)
		);
		memory += w * h * 4 * 1.34;
	}
	hall.dispose();
	return { calls, triangles, memory: memory / 1e6 };
}

test('rooms: the city asks for the light of exactly those rooms that have been baked', () => {
	expect([...READY]).toEqual(ROOMS.filter((name) => existsSync(file(name))));
	const at = beside('/assets/terrain.bin');
	for (const name of ROOMS) expect(at(name) !== undefined).toBe(existsSync(file(name)));
});

test('rooms: each stays inside its share of the frame and of the download', () => {
	for (const room of [...LIST, plain]) {
		const { calls, triangles, memory } = cost(room);
		const files = [file(room.name), file(`${room.name}-pictures`)].filter(existsSync);
		const download = files.reduce((n, f) => n + statSync(f).size, 0) / 1e6;
		console.log(
			`${room.name}: ${calls} calls, ${Math.round(triangles)} triangles, ` +
				`${memory.toFixed(0)} MB of pictures, ${download.toFixed(1)} MB to fetch`
		);
		expect(calls).toBeLessThanOrEqual(150);
		expect(triangles).toBeLessThanOrEqual(1_200_000);
		expect(memory).toBeLessThanOrEqual(60);
		expect(download).toBeLessThanOrEqual(3);
		expect(room.windows.length + room.doors.length).toBeLessThanOrEqual(90);
		if (existsSync(file(room.name))) {
			const { meta } = open(readFileSync(file(room.name)));
			expect(meta.took ?? 0).toBeLessThan(180);
		}
	}
});
