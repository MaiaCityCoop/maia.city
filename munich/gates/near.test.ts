// Famous buildings and bridges are moulded a second time, with all their small parts, for whoever
// comes near. Each weighs up to nine megabytes, so a phone, which shows them only from close by,
// must not mould them from as far away as a computer does.
import { expect, test } from 'bun:test';
import { Vector3 } from 'three';
import { left, nearby, soon } from '../engine/landmarks/detail';
import type { Model } from '../engine/landmarks/models/model';
import type { Quality } from '../engine/part';

const bridge = { name: 'a bridge', at: [0, 0], reach: 80 } as unknown as Model;
/** Metres from its edge at which something is first or last true for whoever walks up to it. */
const first = (is: (eye: Vector3) => boolean) => {
	for (let off = 900; off > 0; off--) if (is(new Vector3(80 + off, 0, 0))) return off;
	return 0;
};
const shown = (quality: Quality, model = bridge) => first((eye) => nearby(eye, model, quality));
const made = (quality: Quality, model = bridge) => first((eye) => soon(eye, model, quality));

test('small parts are moulded a short walk before they show, on every machine', () => {
	for (const quality of ['low', 'medium', 'high'] as const) {
		const ahead = made(quality) - shown(quality);
		expect([quality, ahead >= 60, ahead <= 90]).toEqual([quality, true, true]);
	}
	expect(made('low')).toBeLessThanOrEqual(150);
	expect(made('high')).toBe(259);
});

test('what shows only from close by is moulded no earlier for that', () => {
	const post = { ...bridge, near: 20 } as Model;
	expect(made('high', post) - shown('high', post)).toBeLessThanOrEqual(90);
});

test('whoever has left lets go of them, a phone sooner, and nobody at the edge moulds twice', () => {
	const kept = (quality: Quality) => {
		let off = 1;
		while (!left(new Vector3(80 + off, 0, 0), bridge, quality)) off++;
		return off;
	};
	expect(kept('high')).toBe(701);
	expect(kept('low')).toBeLessThanOrEqual(320);
	for (const quality of ['low', 'medium', 'high'] as const)
		expect(kept(quality) - made(quality)).toBeGreaterThan(120);
});
