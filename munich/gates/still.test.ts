// What stands still is laid once and never again; what moves is laid in the very frame it moves.
import { expect, test } from 'bun:test';
import { Group, Matrix4, Object3D, Scene } from 'three';
import type { Frame } from '../engine/part';
import { Carousel } from '../engine/places/garden/carousel';
import { Huts } from '../engine/places/garden/huts';
import { Still } from '../engine/render/still';

/** How far a place in the scene lies from where three would lay it, had it started from nothing. */
function off(root: Object3D, over = new Matrix4()): number {
	const own = root.matrixAutoUpdate || root.userData.free ? new Matrix4() : root.matrix.clone();
	if (root.matrixAutoUpdate || root.userData.free)
		own.compose(root.position, root.quaternion, root.scale);
	const world = over.clone().multiply(own);
	let worst = 0;
	world.elements.forEach((v, i) => {
		worst = Math.max(worst, Math.abs(v - root.matrixWorld.elements[i]!));
	});
	for (const child of root.children) worst = Math.max(worst, off(child, world));
	return worst;
}
const at = (x: number, name = '') => {
	const o = new Object3D();
	o.position.set(x, 1, -x);
	o.name = name;
	o.userData.free = true;
	return o;
};

test('what never moves is laid once, and the scene does not ask it again', () => {
	const scene = new Scene();
	const still = new Still(scene);
	const part = new Group().add(at(1), at(2).add(at(3)));
	part.userData.free = true;
	scene.add(part);
	scene.updateMatrixWorld();
	let laid = 0;
	part.traverse((o) => {
		const own = o.updateMatrix.bind(o);
		o.updateMatrix = () => {
			laid++;
			own();
		};
	});
	for (let i = 0; i < 10; i++) scene.updateMatrixWorld();
	expect(laid).toBe(0);
	part.traverse((o) => expect(o.matrixAutoUpdate).toBe(false));
	expect(off(scene)).toBeLessThan(1e-9);
	expect(still.resting).toBe(5);
});

test('whatever moves is seen in the same frame, with all that hangs on it, and from then on', () => {
	const scene = new Scene();
	const still = new Still(scene);
	const wheel = at(5).add(at(1).add(at(2)));
	scene.add(new Group().add(wheel, at(9)));
	scene.updateMatrixWorld();
	const steps: (() => void)[] = [
		() => wheel.position.setX(7),
		() => wheel.rotation.set(0, 0.3, 0),
		() => wheel.scale.setScalar(2),
		() => wheel.quaternion.set(0, 1, 0, 0),
		() => wheel.children[0]!.position.setZ(4),
		() => scene.position.setY(1)
	];
	for (const step of steps) {
		step();
		scene.updateMatrixWorld();
		expect(off(scene)).toBeLessThan(1e-9);
	}
	expect(wheel.matrixAutoUpdate).toBe(true);
	expect(still.released).toBe(3);
});

test('a place written by hand counts, though nobody says that it has changed', () => {
	const scene = new Scene();
	new Still(scene);
	const card = new Object3D();
	card.matrixAutoUpdate = false;
	card.matrix.makeTranslation(3, 4, 5);
	card.add(at(1));
	scene.add(card);
	scene.updateMatrixWorld();
	expect(off(scene)).toBeLessThan(1e-9);
	card.matrix.makeRotationY(0.4);
	scene.updateMatrixWorld();
	expect(off(scene)).toBeLessThan(1e-9);
});

test('latecomers, leavers and those who change their place in the tree stand right as well', () => {
	const scene = new Scene();
	const still = new Still(scene);
	const [one, two] = [at(10), at(20)];
	scene.add(one, two);
	scene.updateMatrixWorld();
	const guest = at(3).add(at(4));
	one.add(guest);
	scene.updateMatrixWorld();
	expect(off(scene)).toBeLessThan(1e-9);
	two.add(guest);
	scene.updateMatrixWorld();
	expect(off(scene)).toBeLessThan(1e-9);
	guest.removeFromParent();
	guest.position.setX(33);
	scene.updateMatrixWorld();
	expect(still.resting).toBe(3);
	one.add(guest);
	scene.updateMatrixWorld();
	expect(off(scene)).toBeLessThan(1e-9);
	guest.position.setX(1);
	scene.updateMatrixWorld();
	expect(off(scene)).toBeLessThan(1e-9);
});

test('in the beer garden the huts rest and the carousel turns', () => {
	const scene = new Scene();
	const still = new Still(scene);
	const [huts, carousel] = [new Huts(() => 0), new Carousel(() => 0)];
	for (const { object } of [huts, carousel])
		object.traverse((o) => {
			o.userData.free = o.matrixAutoUpdate;
		});
	scene.add(huts.object, carousel.object);
	scene.updateMatrixWorld();
	const all = still.resting;
	const turns = new Set<number>();
	for (let i = 1; i < 90; i++) {
		carousel.update({
			dt: 1 / 60,
			time: i / 60,
			air: { hour: 15, rain: 0, season: 'summer' }
		} as Frame);
		scene.updateMatrixWorld();
		carousel.object.traverse((o) => {
			if (o.matrixAutoUpdate) turns.add(Math.round(o.matrixWorld.elements[0]! * 1e6));
		});
		expect(off(scene)).toBeLessThan(1e-9);
	}
	huts.object.traverse((o) => expect(o.matrixAutoUpdate).toBe(false));
	expect(turns.size).toBeGreaterThan(20);
	expect([still.released, still.resting]).toEqual([1, all - 1]);
});
