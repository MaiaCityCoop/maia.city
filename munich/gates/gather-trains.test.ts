// A train that runs by is as sharp as the platform before it: every carriage tells where it was and
// is drawn with its own number, whatever its colours.
import { expect, test } from 'bun:test';
import type { InstancedMesh } from 'three';
import type { Frame } from '../engine/part';
import { lay } from '../engine/hacker/field/tracks';
import { Trains } from '../engine/hacker/trains/fleet';
import { CARRIAGE, COLOURS } from '../engine/hacker/trains/skin';
import type { Service } from '../engine/hacker/trains/timetable';
import { drawn, list, listing, unlist } from '../engine/render/gather/movers';

const RUN = { every: 60, from: 0, fast: 20, door: 1, way: 1, units: 2 } as const;

test('carriages go along with their own past, and keep their colours', () => {
	const line = Array.from({ length: 81 }, (_, i): [number, number] => [i * 10, 0]);
	const tracks = lay([line], () => 0);
	const plan: Service[] = [{ ...RUN, track: 0, livery: 2 }];
	const trains = new Trains(tracks, plan);
	trains.grow('s-head');
	trains.grow('s-middle');
	const camera = { position: { x: 400, y: 2, z: 12 } };
	const at = (time: number) => ({ time, air: { night: 0, hour: 12 }, camera }) as unknown as Frame;
	listing.on = true;
	const went: number[] = [];
	for (const time of [22, 22.1]) {
		trains.update(at(time));
		went.length = 0;
		list((_, then, now) => went.push(Math.hypot(now[9]! - then[9]!, now[11]! - then[11]!)));
	}
	unlist();
	expect(went.length).toBeGreaterThan(3);
	for (const metres of went) expect(metres).toBeCloseTo(2, 1);
	const numbers = new Set<number>();
	trains.object.traverse((it) => {
		const mesh = it as InstancedMesh;
		if (mesh.name !== 'train bodies') return;
		expect(drawn.get(mesh.material as never)?.who).toBe(CARRIAGE);
		const car = mesh.geometry.getAttribute('aCar');
		for (let i = 0; i < mesh.count; i++) {
			expect(car.getW(i) % COLOURS).toBe(2);
			expect(numbers.has(car.getW(i))).toBe(false);
			numbers.add(car.getW(i));
		}
	});
	expect(numbers.size).toBe(went.length);
	trains.dispose();
});
