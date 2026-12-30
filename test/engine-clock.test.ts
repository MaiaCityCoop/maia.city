// The one clock of a film with sound and clips: what may hold it, and when.
import { expect, test } from 'bun:test';

// Outside a page a rune is just its value.
Object.assign(globalThis, { $state: (value: unknown) => value });
const { Clock } = await import('../src/lib/engine/clock.svelte');

function film(length = 10) {
	const clock = new Clock();
	clock.length = length;
	const asked: { second: number; moving: boolean; went: boolean }[] = [];
	clock.sound = {
		...{ playing: false, begins: false, went: () => undefined },
		follow(second: number, moving: boolean, went = false) {
			asked.push({ second, moving, went });
			return 0;
		}
	};
	let now = 0;
	const steps = (n: number) => {
		for (let i = 0; i < n; i++) clock.step((now += 20));
	};
	steps(1);
	return { clock, asked, steps };
}

test('a clip that is late never stops a film that runs, so its sound is not cut', () => {
	const { clock, asked, steps } = film();
	steps(50);
	asked.length = 0;
	clock.late({}, true);
	steps(50);
	expect(clock.second).toBeCloseTo(2, 1);
	expect(asked.every((a) => a.moving && !a.went)).toBe(true);
});

test('a film that begins, or begins again, waits for its clip, but not for ever', () => {
	const { clock, asked, steps } = film(1);
	steps(49);
	while (clock.second > 0) steps(1);
	const clip = {};
	clock.late(clip, true);
	asked.length = 0;
	steps(20);
	expect([clock.second, clock.goes]).toEqual([0, false]);
	expect(asked.some((a) => a.moving)).toBe(false);
	clock.late(clip, false);
	steps(10);
	expect(clock.goes).toBe(true);
	expect(clock.second).toBeCloseTo(0.2, 1);
	// Where it never comes, the film goes on without it.
	clock.go(0);
	clock.late(clip, true);
	steps(70);
	expect(clock.second).toBe(0);
	steps(20);
	expect(clock.second).toBeGreaterThan(0.1);
});

test('only somebody who goes elsewhere, and its own end, send the sound', () => {
	const { clock, asked, steps } = film();
	steps(10);
	expect(asked.filter((a) => a.went)).toHaveLength(0);
	clock.go(5);
	steps(3);
	expect(asked.filter((a) => a.went).map((a) => Math.round(a.second))).toEqual([5]);
	clock.go(9.95);
	steps(10);
	expect(asked.filter((a) => a.went)).toHaveLength(3);
});

test('a page that nobody saw for a minute did not stand for its sound', () => {
	const { clock, steps } = film();
	steps(5);
	clock.sound = { playing: false, begins: true, went: () => undefined, follow: () => 0 };
	clock.step(60_000);
	expect(clock.stood).toBeLessThan(0.2);
	expect(clock.goes).toBe(false);
});
