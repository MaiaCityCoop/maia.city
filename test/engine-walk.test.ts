// A world with views is walked through: from where a view stands, by keys, at its own height.
import { expect, test } from 'bun:test';

// Outside a page a rune is just its value.
const state = Object.assign((value: unknown) => value, { raw: (value: unknown) => value });
Object.assign(globalThis, { $state: state });
const { Walk } = await import('../src/lib/engine/walk.svelte');

const view = { id: 'hall', title: 'Hall', eye: [1, 1.6, 2], look: [1, 1.6, -3], fov: 60 } as const;
const walk = () => {
	const w = new Walk();
	w.enter(view);
	return w;
};
const near = (a: readonly number[], b: readonly number[]) =>
	a.forEach((n, i) => {
		expect(n).toBeCloseTo(b[i], 4);
	});

test('it begins where the view stands, and looks where the view looks', () => {
	const { camera, at } = walk();
	expect(at).toBe('hall');
	near(camera.slice(0, 3), view.eye);
	// Along the same line, if not as far off.
	near([camera[3], camera[4]], [1, 1.6]);
	expect(camera[5]).toBeLessThan(2);
	expect(camera.slice(6)).toEqual([60, 1]);
});

test('keys walk where it looks, as fast on a slow screen, and never up or down', () => {
	const [once, often] = [walk(), walk()];
	for (const w of [once, often]) {
		w.drag(0, 300);
		w.press('KeyW', true);
	}
	once.step(0.1);
	for (let i = 0; i < 10; i++) often.step(0.01);
	near(once.camera.slice(0, 3), often.camera);
	expect(once.camera[2]).toBeLessThan(2);
	expect(once.camera[1]).toBeCloseTo(1.6, 5);
	once.press('KeyW', false);
	const before = [...once.camera];
	once.step(0.1);
	expect([...once.camera]).toEqual(before);
});

test('two ways at once are no faster than one, and right is at the right hand', () => {
	const [one, two] = [walk(), walk()];
	one.press('ArrowRight', true);
	one.step(0.1);
	expect(one.camera[0]).toBeGreaterThan(1);
	two.press('KeyD', true);
	two.press('KeyW', true);
	two.step(0.1);
	const far = (w: typeof one) => Math.hypot(w.camera[0] - 1, w.camera[2] - 2);
	expect(far(two)).toBeCloseTo(far(one), 5);
});

test('a page that stood for a minute takes no leap, and only its own keys are its', () => {
	const w = walk();
	expect([w.press('KeyW', true), w.press('Tab', true), w.press('KeyC', true)]).toEqual([
		true,
		false,
		false
	]);
	w.step(60);
	expect(2 - w.camera[2]).toBeLessThan(0.5);
	w.rest();
	const z = w.camera[2];
	w.step(0.1);
	expect(w.camera[2]).toBe(z);
});

test('nobody looks over their own head', () => {
	const w = walk();
	w.drag(0, 1e6);
	w.drag(0, 1);
	// Still before them, and not behind.
	expect(w.camera[5]).toBeLessThan(view.eye[2]);
});

test('the look goes where the hand goes: right is right, and down is down', () => {
	const [right, down] = [walk(), walk()];
	right.drag(100, 0);
	// Ahead is -z, so to the right is +x.
	expect(right.camera[3]).toBeGreaterThan(view.eye[0]);
	down.drag(0, 100);
	expect(down.camera[4]).toBeLessThan(view.eye[1]);
});
