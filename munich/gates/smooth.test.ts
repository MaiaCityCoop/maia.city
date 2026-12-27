// Nothing stutters when it appears: everything is compiled and sent before it is seen, a few
// milliseconds in a frame, and far shadows wait until something has changed. What stands still and
// what moves is still.test.ts.
import { expect, test } from 'bun:test';
import {
	BackSide,
	BoxGeometry,
	type BufferGeometry,
	type Camera,
	DirectionalLight,
	DoubleSide,
	Group,
	InstancedMesh,
	type Material,
	Mesh,
	MeshDepthMaterial,
	MeshStandardMaterial,
	type Object3D,
	PerspectiveCamera,
	Scene,
	Texture,
	Vector3,
	type WebGLRenderer
} from 'three';
import type { Frame, Part } from '../engine/part';
import { inTurn, outOfSight, PARTS } from '../engine/parts';
import { Ahead } from '../engine/render/ahead';
import { Arrival } from '../engine/render/arrival';
import { shown } from '../engine/render/heights';
import { Plan } from '../engine/render/plan';
import { Queue } from '../engine/render/queue';

/** A clock that only moves while somebody works. */
function shift() {
	let now = 0;
	const done: string[] = [];
	function* job(name: string, pieces: number, ms: number) {
		for (let i = 0; i < pieces; i++) {
			now += ms;
			done.push(name);
			yield;
		}
	}
	return { queue: new Queue(() => now), job, done, now: () => now };
}

test('the queue works a few milliseconds in a frame and never leaves a frame without progress', () => {
	const { queue, job, done, now } = shift();
	void queue.add(job('a', 10, 1));
	void queue.add(job('slow', 2, 30));
	queue.work(4);
	expect(done.length).toBe(4);
	queue.work(4);
	queue.work(4);
	// A piece that cannot be cut is done alone; nothing else is put into the same frame.
	expect(now()).toBe(40);
	expect(queue.work(4)).toBe(true);
	expect(now()).toBe(70);
	expect(queue.work(4)).toBe(false);
	expect(done.length).toBe(12);
});

test('what is asked for first comes first, and each one is told when it is done', async () => {
	const { queue, job, done } = shift();
	const told: string[] = [];
	const lake = queue.add(job('lake', 2, 1), 9).then(() => told.push('lake'));
	const street = queue.add(job('street', 2, 1), 1).then(() => told.push('street'));
	queue.work(2);
	expect(done).toEqual(['street', 'street']);
	queue.finish();
	await Promise.all([lake, street]);
	expect(done).toEqual(['street', 'street', 'lake', 'lake']);
	expect(told).toEqual(['street', 'lake']);
});

test('a job that fails tells whoever asked for it, and the others go on', async () => {
	const { queue, job, done } = shift();
	const broken = queue.add(
		(function* () {
			yield;
			throw new Error('no such picture');
		})()
	);
	const told = broken.catch((e: Error) => e.message);
	void queue.add(job('next', 1, 1));
	queue.finish();
	expect(await told).toBe('no such picture');
	expect(done).toEqual(['next']);
});

/** Ten seconds at sixty frames; says how often each of the sun's maps was drawn. */
function drawnIn10s(step: (k: number) => { x?: number; sun?: number; change?: number }, zoom = 0) {
	const plan = new Plan();
	const count = [0, 0, 0, 0];
	const each: number[][] = [];
	for (let k = 0; k < 600; k++) {
		const { x = 0, sun = 0, change = 0 } = step(k);
		const camera = new PerspectiveCamera(42, 16 / 9, 0.3, 9000);
		camera.position.set(x, zoom ? 700 : 1.7, 0);
		camera.lookAt(x, zoom ? 0 : 1.7, -300);
		camera.updateMatrixWorld();
		const high = 0.8 + sun;
		const dir = new Vector3(Math.cos(high), Math.sin(high), 0.2).normalize();
		plan.update(camera, zoom ? 700 : 1.7, k ? 1 / 60 : 0, dir, 2048, change);
		each.push([...plan.due]);
		for (const i of plan.due) count[i]!++;
	}
	return { count, each };
}

test('the widest shadow map waits while nothing has changed, the nearest never does', () => {
	const { count } = drawnIn10s(() => ({}));
	expect(count[0]).toBe(600);
	expect(count[3]).toBeLessThanOrEqual(2);
	// On foot it is left behind only after a long way; from the air sooner, but never each frame.
	expect(drawnIn10s((k) => ({ x: k * 0.024 })).count[3]).toBeLessThanOrEqual(2);
	expect(drawnIn10s((k) => ({ x: k * 0.5 }), 1).count[3]).toBeLessThan(20);
});

test('when the sun moves or something comes or goes, every map follows at once', () => {
	const RAD = Math.PI / 180;
	// An hour of the clock in ten seconds: the sun climbs, and no edge of a shadow may jump.
	const day = drawnIn10s((k) => ({ sun: (k * 15 * RAD) / 600 }));
	expect(day.count[3]).toBeGreaterThan(100);
	const leap = drawnIn10s((k) => ({ sun: k < 100 ? 0 : 2 * RAD }));
	expect(leap.each[100]).toEqual([0, 1, 2, 3]);
	const coming = drawnIn10s((k) => ({ change: k < 100 ? 0 : 1 }));
	expect(new Set(coming.each.slice(100, 104).flat())).toEqual(new Set([0, 1, 2, 3]));
	// But one large map in a frame at most.
	for (const due of coming.each.slice(100)) expect(due.length).toBeLessThanOrEqual(2);
});

/** A card that remembers the order in which things happen, and compiles when it is told to. */
function onlookers() {
	const log: string[] = [];
	const compiled: (() => void)[] = [];
	let now = 0;
	const ahead = {
		compile: (o: Object3D) => {
			log.push(`compile ${o.name}`);
			return new Promise<void>((done) => compiled.push(done));
		},
		*send(o: Object3D) {
			for (let i = 0; i < 3; i++) {
				now += 3;
				log.push(`send ${o.name}`);
				yield;
			}
		}
	};
	const arrival = new Arrival(ahead, () => now);
	const part = (name: string): Part => {
		const object = new Group();
		object.name = name;
		return {
			...{ layer: 'trees', object, dispose() {} },
			update: () => void log.push(`move ${name}`)
		};
	};
	const frame = async () => {
		log.push('frame');
		arrival.step({ dt: 1 / 60 } as Frame);
		for (let i = 0; i < 5; i++) await Promise.resolve();
	};
	return { log, compiled, arrival, part, frame };
}

test('a part is moved, compiled and sent before it is seen, and parts of one house come together', async () => {
	const { log, compiled, arrival, part, frame } = onlookers();
	arrival.begin();
	const [faces, towers] = [part('faces'), part('towers')];
	for (const { object } of [faces, towers]) arrival.hide(object);
	let shown = false;
	const coming = arrival.show([faces, towers]).then(() => {
		shown = true;
	});
	await frame();
	expect(log).toEqual(['frame', 'move faces', 'move towers', 'compile faces', 'compile towers']);
	compiled[0]!();
	for (let i = 0; i < 4; i++) await frame();
	expect(log.filter((l) => l === 'send faces').length).toBe(3);
	expect([shown, arrival.hides(faces.object)]).toEqual([false, true]);
	compiled[1]!();
	for (let i = 0; i < 4; i++) await frame();
	await coming;
	expect([arrival.hides(faces.object), arrival.hides(towers.object)]).toEqual([false, false]);
	// Three milliseconds each: no picture stands longer for them than thirty a second allow.
	for (const run of log.join(' ').split('frame'))
		expect((run.split('send').length - 1) * 3).toBeLessThan(1000 / 30);
	arrival.end();
});

test('a slow part may be built in pieces, and a film gets all of it at once', async () => {
	const { log, arrival, part, frame } = onlookers();
	function* slow() {
		log.push('walls');
		yield;
		log.push('roof');
		return 'house';
	}
	expect(await arrival.turn(slow)).toBe('house');
	arrival.hide(part('x').object);
	await arrival.show([part('x')]);
	expect(log).toEqual(['walls', 'roof']);
	arrival.begin();
	const made = arrival.turn(slow);
	const read = arrival.turn(async () => 'file');
	await frame();
	expect([await made, await read]).toEqual(['house', 'file']);
	arrival.end();
});

test('what stands near the eye is built before the rest, after the houses', () => {
	const names = (x: number, z: number) => inTurn(PARTS, { x, z }).map(({ name }) => name);
	const wave = names(911, -600).indexOf('Eisbach wave');
	expect(wave).toBeLessThan(names(911, -600).indexOf('people'));
	// From the other end of the city it comes after all that stands around the eye.
	const away = names(-1500, 1500);
	expect(away.indexOf('Eisbach wave')).toBeGreaterThan(away.indexOf('people'));
	// And from far away in the street it is not drawn at all; from a tower it is.
	expect(outOfSight([1568, -2456], { x: 0, z: 0 }, 1.7)).toBe(true);
	expect(outOfSight([1568, -2456], { x: 900, z: -1150 }, 1.7)).toBe(false);
	expect(outOfSight([1568, -2456], { x: 0, z: 0 }, 56)).toBe(false);
	const stone = PARTS.filter(({ layer }) => layer === 'facades').length;
	expect(wave).toBe(stone);
});

test('a slow machine gives half of its time to what is still to come, a fast one 4 ms', () => {
	const share = (frameMs: number) => {
		let now = 0;
		const arrival = new Arrival({ compile: async () => {}, send: function* () {} }, () => now);
		void arrival.queue.add(
			(function* () {
				for (;;) {
					now += 1;
					yield;
				}
			})()
		);
		arrival.step({} as Frame);
		now += frameMs;
		const before = now;
		arrival.step({} as Frame);
		return now - before;
	};
	expect(share(8)).toBe(4);
	expect(share(30)).toBe(4);
	expect(share(400)).toBe(200);
	expect(share(9000)).toBe(500);
});

/** Opens a city of `jobs`, each asked for when the one before is done, on a screen of sixty pictures
 * a second, where each takes `own` ms to draw: how long one waits, and for the slowest of them. */
async function opening(jobs: number, pieces: number, own: number) {
	let now = 0;
	const arrival = new Arrival({ compile: async () => {}, send: function* () {} }, () => now);
	arrival.begin();
	function* job() {
		for (let k = 0; k < pieces; k++) yield void (now += 2);
	}
	let left = jobs;
	void (async () => {
		for (; left; left--) await arrival.turn(job);
	})();
	let slowest = 0;
	while (left) {
		const from = now;
		arrival.start();
		now += own;
		arrival.step({} as Frame);
		for (let i = 0; i < 20 * jobs; i++) await Promise.resolve();
		now = (Math.ceil((now * 60) / 1000 - 1e-6) * 1000) / 60;
		slowest = Math.max(slowest, now - from);
	}
	arrival.end();
	return { wait: now, slowest };
}

test('until the city stands it gets what thirty pictures a second leave over', async () => {
	for (const own of [3, 8]) {
		const { wait, slowest } = await opening(20, 250, own);
		expect(slowest).toBeLessThanOrEqual(1000 / 30 + 0.01);
		// Ten seconds of work: at four milliseconds a frame one waited for forty.
		expect(wait).toBeLessThan(20_000);
	}
	// Where a picture takes seconds nobody waits for it: most of the time goes into the city, and
	// a job that is asked for late does not wait for the next picture.
	expect((await opening(20, 1000, 1500)).wait).toBeLessThan(40_000 * 1.5);
	expect((await opening(40, 5, 3000)).wait).toBeLessThan(5 * 3000);
});

test('walking away from a part does not draw the map of heights anew', () => {
	const scene = new Scene();
	const [houses, lake] = [new Group(), new Group()];
	scene.add(houses, lake);
	const before = shown(scene);
	lake.visible = false;
	expect(shown(scene)).not.toBe(before);
	// Hidden only because it is far away: it still stands in the city.
	lake.userData.far = true;
	expect(shown(scene)).toBe(before);
});

/** Stands in for three's renderer: it writes down what is compiled, uploaded and drawn, and where. */
function pretend() {
	const known = new Map<Material, { uniforms: object; currentProgram: { getUniforms(): void } }>();
	const asked: { material: Material; scene: Object3D | null; aside: boolean }[] = [];
	const [pictures, drawn]: [Texture[], { children: Object3D[]; corners: number }[]] = [[], []];
	let target: object | null = null;
	const renderer = {
		properties: { get: (m: Material) => known.get(m) ?? {} },
		getRenderTarget: () => target,
		setRenderTarget: (to: object | null) => {
			target = to;
		},
		compileAsync: async (row: Object3D, _camera: Camera, scene: Object3D | null = null) =>
			row.traverse((o) => {
				const { material } = o as Mesh<BufferGeometry, Material>;
				known.set(material, { uniforms: {}, currentProgram: { getUniforms() {} } });
				asked.push({ material, scene, aside: target !== null });
			}),
		initTexture: (t: Texture) => void pictures.push(t),
		render: ({ children }: Scene) => {
			const mesh = children.at(-1) as Mesh;
			if (mesh.visible) drawn.push({ children, corners: mesh.geometry.drawRange.count });
		}
	};
	return { renderer: renderer as unknown as WebGLRenderer, asked, pictures, drawn };
}

test('only what stands near the eye is sent ahead; the rest comes when somebody does', () => {
	const { renderer, pictures, drawn } = pretend();
	const eye = new PerspectiveCamera();
	const ahead = new Ahead(renderer, new Scene(), eye, new Scene());
	const at = (x: number, whole = false) => {
		const map = new Texture();
		map.needsUpdate = true;
		const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map }));
		mesh.position.x = x;
		// Whoever says that it must not be culled may be anywhere.
		mesh.frustumCulled = !whole;
		mesh.updateMatrixWorld();
		return { mesh, map };
	};
	const [near, far, wide] = [at(100), at(3000), at(3000, true)];
	const part = new Group().add(near.mesh, far.mesh, wide.mesh);
	const sent = () => {
		for (const _ of { [Symbol.iterator]: () => ahead.send(part) as Iterator<unknown> });
	};
	sent();
	expect(pictures).toEqual([near.map, wide.map]);
	expect(drawn.length).toBe(2);
	eye.position.x = 2800;
	pictures.length = 0;
	sent();
	expect(pictures).toEqual([far.map, wide.map]);
});

test('every material is compiled in the light of the city, and for its shadow without any', async () => {
	const { renderer, asked, pictures, drawn } = pretend();
	const [scene, dark] = [new Scene(), new Scene()];
	const ahead = new Ahead(renderer, scene, new PerspectiveCamera(), dark);
	const map = new Texture();
	map.needsUpdate = true;
	const [wall, leaf] = [
		new MeshStandardMaterial({ map }),
		new MeshStandardMaterial({ side: DoubleSide })
	];
	const own = new MeshDepthMaterial();
	const box = new BoxGeometry();
	const [house, twin, tree] = [new Mesh(box, wall), new Mesh(box, wall), new Mesh(box, leaf)];
	const lawn = new InstancedMesh(box, wall, 3);
	for (const o of [house, twin, tree]) o.castShadow = true;
	tree.customDepthMaterial = own;
	tree.visible = false;
	const part = new Group().add(house, twin, tree, lawn);
	const sun = new DirectionalLight();
	scene.add(sun, part);
	await ahead.compile(part);
	expect(asked.every(({ aside }) => aside)).toBe(true);
	const lit = asked.filter((a) => a.scene === scene).map((a) => a.material);
	expect(lit).toEqual([wall, leaf, wall]);
	const cast = asked.filter((a) => a.scene === dark).map((a) => a.material);
	expect(cast.length).toBe(2);
	expect([cast[0]!.side, cast[1]]).toEqual([BackSide, own]);
	for (const _ of { [Symbol.iterator]: () => ahead.send(part) as Iterator<unknown> });
	expect(pictures).toEqual([map]);
	// One corner of each, alone with the sun, and everything stands as it stood before.
	expect(drawn.map(({ children }) => children)).toEqual([
		[sun, house],
		[sun, tree],
		[sun, lawn]
	]);
	expect(drawn.every(({ corners }) => corners === 3)).toBe(true);
	expect([tree.visible, box.drawRange.count, renderer.getRenderTarget()]).toEqual([
		...[false, Infinity, null]
	]);
	expect(scene.children).toEqual([sun, part]);
});
