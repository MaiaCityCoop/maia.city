// What somebody who walks has under their feet: the parts of a world that say they carry.
import { expect, test } from 'bun:test';
import { Ground } from '../src/lib/engine/ground';

// Outside a page a rune is just its value.
const state = Object.assign((value: unknown) => value, { raw: (value: unknown) => value });
Object.assign(globalThis, { $state: state });
const { Walk } = await import('../src/lib/engine/walk.svelte');

/** A flat piece from x to x and z to z, its upper side up. */
function flat(x: [number, number], z: [number, number], y: number) {
	const at = [x[0], y, z[0], x[1], y, z[0], x[1], y, z[1], x[0], y, z[1]];
	const corners = new Float32Array(32);
	for (let i = 0; i < 4; i++) corners.set([...at.slice(i * 3, i * 3 + 3), 0, 1, 0, 0, 0], i * 8);
	return { corners, faces: new Uint32Array([0, 2, 1, 0, 3, 2]), how: { place: [0, 0, 0] } };
}
/** A floor, five steps that climb towards -z, and an upper floor behind them. */
const stairs = () => [
	flat([-3, 3], [-9, 3], 0),
	...Array.from({ length: 5 }, (_, i) =>
		flat([-0.5, 0.5], [-0.3 * (i + 1), -0.3 * i], 0.2 * (i + 1))
	),
	flat([-3, 3], [-6, -1.5], 1.2)
];
const view = { id: 'foot', title: 'Foot', eye: [0, 1.6, 1], look: [0, 1.6, -9], fov: 60 } as const;
function walker(from: readonly [number, number, number] = view.eye) {
	const w = new Walk();
	w.ground = new Ground(stairs());
	w.enter({ ...view, eye: from, look: [from[0], from[1], -9] });
	return w;
}
const walkFor = (w: InstanceType<typeof Walk>, seconds: number, ...keys: string[]) => {
	for (const k of keys) w.press(k, true);
	for (let i = 0; i < seconds * 60; i++) w.step(1 / 60);
	for (const k of keys) w.press(k, false);
	return w.camera;
};

test('the ground is the highest that a foot can still step on', () => {
	const g = new Ground(stairs());
	expect(g.under(2, 0, 0)).toBeCloseTo(0);
	expect(g.under(0, -0.15, 0)).toBeCloseTo(0.2);
	// Below the upper floor, and on it.
	expect(g.under(2, -3, 0)).toBeCloseTo(0);
	expect(g.under(2, -3, 1.2)).toBeCloseTo(1.2);
	expect(g.under(50, 50, 0)).toBeNull();
});

test('a side faces the way its normals say, however its corners are wound', () => {
	const { corners, how } = flat([0, 1], [0, 1], 0.5);
	const other = new Ground([{ corners, how, faces: new Uint32Array([0, 1, 2, 0, 2, 3]) }]);
	expect(other.under(0.5, 0.5, 1)).toBeCloseTo(0.5);
});

test('a thing stands turned, larger and elsewhere, and so does its ground', () => {
	const how = { place: [10, 1, 0], turn: 90, size: 2 };
	const g = new Ground([{ ...flat([0, 1], [-0.1, 0.1], 0.5), how }]);
	// What lay along +x lies along -z after a quarter against the clock.
	expect(g.under(10, -1.8, 2)).toBeCloseTo(2);
	expect(g.under(11.5, 0, 2)).toBeNull();
});

test('keys alone lead up the stairs, and down again', () => {
	const w = walker();
	const top = walkFor(w, 2.2, 'KeyW');
	expect(top[2]).toBeLessThan(-2);
	expect(top[1]).toBeCloseTo(1.2 + 1.6, 1);
	const foot = walkFor(w, 2.4, 'KeyS');
	expect(foot[2]).toBeGreaterThan(0.3);
	expect(foot[1]).toBeCloseTo(1.6, 1);
});

test('nobody falls off an edge, nor leaves the world: they go along it', () => {
	const w = walker([0, 2.8, -3]);
	const edge = walkFor(w, 4, 'KeyS', 'KeyD');
	expect(edge[1]).toBeCloseTo(2.8, 1);
	expect(edge[2]).toBeLessThan(-1.2);
	const far = walkFor(walker([2, 1.6, 2]), 5, 'KeyD');
	expect(far[0]).toBeLessThanOrEqual(3.2);
});

test('a world that does not say what carries is walked at the height of the view', () => {
	const w = new Walk();
	w.enter(view);
	expect(walkFor(w, 2, 'KeyW')[1]).toBeCloseTo(1.6, 5);
});
