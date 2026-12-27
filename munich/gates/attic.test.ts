// What a visitor has left behind goes back from the card, and comes again when they return; and the
// scales inside a page find the city they are to weigh.
import { expect, test } from 'bun:test';
import {
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	DataTexture,
	Group,
	InstancedMesh,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	Scene,
	WebGLRenderer
} from 'three';
import { pack, unpack } from '../city/pack';
import { garagePaint } from '../engine/move/paint';
import { Rear } from '../engine/move/rear';
import { Ahead } from '../engine/render/ahead';
import { Attic, KEPT } from '../engine/render/attic';
import { lighten } from '../engine/render/carry';
import { once } from '../engine/render/once';
import { keepBook } from '../film/weight/card';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { forgetSteps, type WaterMeta } from '../engine/water/file';
import { Sheet } from '../engine/water/sheet';
import { Cards } from '../engine/traffic/look/material';
import { ear } from '../film/weight/ear';
import { shares } from '../film/weight/parts';
import { asset, ground } from './read';

function city() {
	const canvas = paperCanvas(64, 64);
	const book = keepBook(canvas.getContext('webgl2')!);
	const scene = new Scene();
	const camera = new PerspectiveCamera();
	const renderer = new WebGLRenderer({ canvas });
	const attic = new Attic(renderer, scene);
	let now = 0;
	/** Looks on for so many seconds, two pictures in each. */
	const look = (seconds: number) => {
		for (let i = 0; i < seconds * 2; i++) {
			renderer.render(scene, camera);
			attic.step((now += 0.5));
		}
	};
	const all = () => book.held().textures + book.held().buffers;
	return { book, scene, renderer, attic, look, all };
}

const picture = () => {
	const map = new DataTexture(new Uint8Array(256 * 256 * 4), 256, 256);
	map.needsUpdate = true;
	return map;
};
const sheet = (map = picture()) => {
	const corners = new BufferAttribute(new Float32Array(90_000), 3);
	const shape = new BufferGeometry().setAttribute('position', corners);
	const mesh = new Mesh(shape, new MeshBasicMaterial({ map }));
	mesh.frustumCulled = false;
	return mesh;
};

test('a hall that nobody sees any more leaves the card, and is there again for the next guest', () => {
	const { scene, look, all, attic } = city();
	const hall = new Group();
	const crowd = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2000);
	crowd.frustumCulled = false;
	look(1);
	const empty = all();
	scene.add(hall.add(sheet(), crowd));
	look(4);
	const full = all();
	expect(full - empty).toBeGreaterThan(256 * 256 * 4 + 360_000 + 2000 * 64);
	hall.visible = false;
	look(KEPT / 2);
	expect(all()).toBe(full);
	look(KEPT * 2);
	expect(all() - empty).toBeLessThan(1000);
	expect(attic.given).toBe(3);
	hall.visible = true;
	look(4);
	expect(all()).toBe(full);
	// And goes once more, as often as somebody comes and leaves.
	for (let i = 0; i < 4; i++) {
		hall.visible = false;
		look(KEPT * 2);
		expect(all() - empty).toBeLessThan(1000);
		hall.visible = true;
		look(4);
		expect(all()).toBe(full);
	}
});

test('what is still seen elsewhere, or could not come back, stays on the card', () => {
	const { scene, look, all } = city();
	const [mine, shared] = [sheet(), picture()];
	const [seen, alike] = [sheet(shared), sheet(shared)];
	// Another shape out of the same corners as one that is seen.
	alike.geometry.setAttribute('position', seen.geometry.getAttribute('position'));
	const gone = sheet(once(picture()));
	scene.add(mine, seen, alike, gone);
	look(4);
	const full = all();
	mine.visible = alike.visible = false;
	look(KEPT * 3);
	expect(full - all()).toBe(360_000 + 256 * 256 * 4);
	gone.visible = false;
	look(KEPT * 3);
	// Its corners go, its picture has no numbers left to come back with.
	expect(full - all()).toBe(2 * 360_000 + 256 * 256 * 4);
});

test('a crowd whose rows are written one by one comes back with all of its rows', () => {
	const { scene, renderer, look } = city();
	const table = picture();
	const crowd = sheet(table);
	scene.add(crowd);
	look(2);
	const rows: number[] = [];
	const card = renderer.getContext() as unknown as Record<string, unknown>;
	card.texSubImage2D = (...given: number[]) => void rows.push(given[5]!);
	const write = () => {
		table.addUpdateRange(0, 256 * 4);
		table.needsUpdate = true;
		look(1);
		return rows.splice(0);
	};
	expect(write()).toEqual([1]);
	crowd.visible = false;
	look(KEPT * 2);
	crowd.visible = true;
	expect(write()).toEqual([256]);
	expect(write()).toEqual([1]);
});

test('a thing that somebody asks for unseen is not sent to and fro for ever', () => {
	const { scene, renderer, look, attic } = city();
	const map = picture();
	const hidden = sheet(map);
	scene.add(hidden);
	look(2);
	hidden.visible = false;
	for (let i = 0; i < 100; i++) {
		renderer.initTexture(map);
		look(2);
	}
	expect(attic.given).toBeLessThan(5);
});

test('a picture that was painted from before the city stood still gets small on a phone', () => {
	const { scene, renderer, look, book } = city();
	const map = new DataTexture(new Uint8Array(512 * 512 * 4), 512, 512);
	map.generateMipmaps = map.needsUpdate = true;
	const tree = sheet(map);
	scene.add(tree);
	look(1);
	const before = book.held().textures;
	lighten(true);
	try {
		const ahead = new Ahead(renderer, scene, new PerspectiveCamera(), new Scene());
		for (const _ of ahead.send(tree) as Generator);
		look(1);
	} finally {
		lighten(false);
	}
	expect(map.image.width).toBe(256);
	expect(before - book.held().textures).toBeGreaterThan(512 * 512 * 3);
});

test('the scales find the city, made before its renderer or after it', () => {
	for (const before of [true, false]) {
		const listener = ear();
		const world = globalThis as { __THREE_DEVTOOLS__?: EventTarget };
		const was = world.__THREE_DEVTOOLS__;
		world.__THREE_DEVTOOLS__ = listener.target;
		try {
			const early = before ? new Scene() : undefined;
			const canvas = paperCanvas(64, 64);
			const book = keepBook(canvas.getContext('webgl2')!);
			const renderer = new WebGLRenderer({ canvas });
			const scene = early ?? new Scene();
			// Scenes for a single picture are made all the time.
			new Scene().add(new Mesh());
			const part = sheet();
			part.name = 'houses';
			scene.add(new Group(), new Group(), part);
			renderer.render(scene, new PerspectiveCamera());
			const heard = listener.heard()!;
			expect(heard.renderer).toBe(renderer);
			const [first] = shares(book, heard.scene, heard.renderer);
			expect(first).toMatchObject({ name: 'houses', buffers: 360_000 });
		} finally {
			if (was) world.__THREE_DEVTOOLS__ = was;
			else delete world.__THREE_DEVTOOLS__;
		}
	}
});

test('one small list of a file does not hold the whole file in memory', () => {
	const file = pack({ few: new Uint16Array(4), many: new Int32Array(100_000) }, {});
	const { arrays } = unpack(file.buffer as ArrayBuffer);
	expect(arrays.few!.buffer.byteLength).toBe(8);
	expect(arrays.many!.length).toBe(100_000);
});

test('all garages of the city share one sheet of writing, a small one on a phone', () => {
	const back = paperPage();
	lighten(true);
	try {
		const [one, two] = [1, 2].map(() => garagePaint(new Cards(2), new Rear()).paper.value!);
		expect(two).toBe(one!);
		const { width, height } = one!.image as HTMLCanvasElement;
		expect(Math.max(width, height)).toBeLessThanOrEqual(2048);
	} finally {
		lighten(false);
		back();
	}
});

test('the water answers the same from half the memory, and lets go of what only its building needs', () => {
	const { meta, arrays } = asset<WaterMeta>('water');
	const sheet = new Sheet(meta, arrays, ground());
	const places = Array.from({ length: 20_000 }, (_, i): [number, number] => {
		const [x, z] = sheet.corner((i * 7) % sheet.tiles.length);
		return [x + ((i * 3.7) % 32), z + ((i * 5.3) % 32)];
	});
	const ask = () =>
		places.map(([x, z]) => (sheet.read(x, z) ? { ...sheet.here, bank: sheet.bankOf(x, z) } : null));
	const before = ask();
	expect(before.filter(Boolean).length).toBeGreaterThan(5000);
	const heavy = process.memoryUsage().external;
	sheet.rest();
	forgetSteps(arrays);
	Bun.gc(true);
	expect(heavy - process.memoryUsage().external).toBeGreaterThan(70e6);
	let worst = 0;
	ask().forEach((now, i) => {
		const was = before[i]!;
		expect(!!now).toBe(!!was);
		if (!now) return;
		for (const key of Object.keys(now) as (keyof typeof now)[])
			worst = Math.max(worst, Math.abs(now[key] - was[key]));
	});
	expect(worst).toBeLessThan(0.002);
	expect(arrays.ringPoints!.length).toBeGreaterThan(100);
});
