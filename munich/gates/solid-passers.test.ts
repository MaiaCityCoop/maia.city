// Whoever runs into somebody in the street is stopped, from behind and from the side too, and always
// finds a way on: with the very people of the city and the walker's own step.
import { expect, test } from 'bun:test';
import { inBlocks, People } from '../engine/people/table';
import { SCENES } from '../engine/people/crowd';
import { Passers } from '../engine/move/passers';
import { height, space, town } from './solid/town';

const RADIUS = 0.3;
const TALL = 1.75;

const people = () => {
	const { ways, people: street } = town();
	return new People(inBlocks([...street]), ways, height);
};

test('nobody runs through somebody who walks, from behind or from the side', () => {
	const [all, room] = [people(), space()];
	const passers = new Passers({ people: all, out: new Float32Array(SCENES.length).fill(1) });
	const at = { x: 0, y: 0, z: 0, heading: 0 };
	const walking = all.list.map((_, i) => i).filter((i) => all.walks(i));
	const some = walking.filter((_, k) => k % Math.ceil(walking.length / 150) === 0);
	let [met, through, held] = [0, 0, 0];
	for (const i of some)
		for (const turn of [0, Math.PI / 2, -Math.PI / 2]) {
			const start = 100;
			const first = { ...all.whereIs(i, start + 1, at) };
			const way = first.heading + turn;
			const [fx, fz] = [Math.sin(way), -Math.cos(way)];
			// Four metres off, running so that both are at one place after a second.
			const me = { x: first.x - fx * 4, y: first.y, z: first.z - fz * 4 };
			room.crowded = 0;
			if (!room.free(me.x, me.y, me.z, RADIUS, TALL)) continue;
			met++;
			let [least, still] = [9, 0];
			for (let k = 0; k < 150; k++) {
				const time = start + k / 60;
				const was = { ...me };
				[me.x, me.z] = [me.x + (fx * 4) / 60, me.z + (fz * 4) / 60];
				passers.to(time);
				room.crowded = 0;
				passers.crowd(room, me.x, me.z);
				if (!room.push(me, RADIUS, TALL)) Object.assign(me, was);
				all.whereIs(i, time, at);
				least = Math.min(least, Math.hypot(at.x - me.x, at.z - me.z));
				still = Math.hypot(me.x - was.x, me.z - was.z) < 0.002 ? still + 1 : 0;
			}
			if (least < 0.3) through++;
			if (still > 90) held++;
		}
	room.crowded = 0;
	console.log(`${met} runs into ${some.length} people: ${through} through, ${held} held fast`);
	expect(met).toBeGreaterThan(200);
	expect(through / met).toBeLessThan(0.02);
	// Whoever runs on into a wall stands; nobody is held by the people alone.
	expect(held / met).toBeLessThan(0.1);
}, 110000);

test('whoever is not out does not stand in the way, and asking makes no garbage', () => {
	const [all, room] = [people(), space()];
	const at = { x: 0, y: 0, z: 0, heading: 0 };
	const i = all.list.findIndex((_, k) => all.walks(k));
	const nobody = new Passers({ people: all, out: new Float32Array(SCENES.length) });
	all.whereIs(i, 0, at);
	room.crowded = 0;
	nobody.crowd(room, at.x, at.z);
	expect(room.crowded).toBe(0);
	const everybody = new Passers({ people: all, out: new Float32Array(SCENES.length).fill(1) });
	everybody.crowd(room, at.x, at.z);
	expect(room.crowded).toBeGreaterThan(0);
	const boxes = room.boxes.slice();
	room.crowded = 0;
	everybody.crowd(room, at.x, at.z);
	expect(room.boxes.every((b, k) => b === boxes[k])).toBe(true);
	room.crowded = 0;
});
