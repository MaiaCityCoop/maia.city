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

test('a second takes them four and a half metres or so, in short steps however slow the screen', () => {
	const [w, tall] = [walk(), walk()];
	for (const one of [w, tall]) one.press('KeyW', true);
	for (let i = 0; i < 60; i++) w.step(1 / 60);
	expect(2 - w.camera[2]).toBeCloseTo(4.4, 3);
	// A stair of 20 cm treads, each 19 cm high: no slow picture leaps over two of them.
	const under = (_: number, z: number, feet: number) => {
		const y = Math.max(0, Math.ceil((1.5 - z) / 0.2)) * 0.19;
		return y <= feet + 0.35 ? y : null;
	};
	tall.ground = { under } as unknown as NonNullable<typeof tall.ground>;
	for (let i = 0; i < 30; i++) tall.step(0.1);
	expect(tall.camera[1]).toBeGreaterThan(3);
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

test('a stick under a thumb walks where it points, slower near its middle, and never faster than keys', () => {
	const gone = (way: [number, number], ...keys: string[]) => {
		const w = walk();
		for (const key of keys) w.press(key, true);
		w.push(...way);
		for (let i = 0; i < 60; i++) w.step(1 / 60);
		return [w.camera[0] - 1, 2 - w.camera[2]];
	};
	near(gone([1, 0]), [0, 4.4]);
	near(gone([0, 0.5]), [2.2, 0]);
	near(gone([-3, 0]), [0, -4.4]);
	near(gone([1, 0], 'KeyW'), [0, 4.4]);
	const w = walk();
	w.push(1, 0);
	w.rest();
	w.step(1);
	near(w.camera.slice(0, 3), view.eye);
});
