// Clouds are held to what is known about real ones: a few giants among many scraps, one flat floor
// for all of them, edges that are sharp where a cloud grows and torn where it dissolves, and the
// tones of photographs taken in Munich.
import { beforeAll, expect, test } from 'bun:test';
import { Scene } from 'three';
import { airFor } from '../engine/air';
import { BEHIND } from '../engine/sky/air.glsl';
import { skyRadiance } from '../engine/sky/atmosphere';
import { greyOf } from '../engine/render/develop';
import {
	cloudAt,
	CURL,
	BILLOW,
	type Field,
	fieldOf,
	SPAN,
	type Stuff
} from '../engine/sky/cloudfield';
import { heaps } from '../engine/sky/cloudmap';
import { Light } from '../engine/sky/light';
import { brightOf } from '../engine/sky/march.glsl';
import { cloudBlock, cloudMap } from '../engine/sky/noise';
import { cloud, sky } from '../engine/sky/uniforms';
import { veilPicture } from '../engine/sky/veil';
import { DAY, sunAt } from '../engine/sun';
import type { Weather } from '../film/types';

let stuff: Stuff;
beforeAll(() => {
	stuff = { map: cloudMap(), block: cloudBlock() };
});
const madeOf = (weather: Weather) => fieldOf(airFor('summer', weather, 12, sunAt(DAY.summer, 12)));
/** Loss straight up through all the cloud over a place. */
function lossOver(f: Field, x: number, z: number): number {
	const step = (f.top - f.base) / 20;
	let sum = 0;
	for (let k = 0; k < 20; k++) sum += cloudAt(stuff, f, x, f.base + (k + 0.5) * step, z);
	return sum * step * f.dense;
}
const sorted = (values: number[]) => values.sort((a, b) => a - b);
const middle = (values: number[]) => sorted(values)[values.length >> 1]!;

/** Widths in metres of the separate clouds over the whole field, seen from straight below. */
function widths(f: Field): number[] {
	const n = 240;
	const cell = SPAN / n;
	const full = Array.from({ length: n * n }, (_, p) =>
		lossOver(f, (p % n) * cell, Math.floor(p / n) * cell) > 0.4 ? 1 : 0
	);
	const out: number[] = [];
	for (let p = 0; p < n * n; p++) {
		if (!full[p]) continue;
		const todo = [p];
		full[p] = 0;
		let size = 0;
		while (todo.length) {
			const q = todo.pop()!;
			size++;
			const [i, j] = [q % n, Math.floor(q / n)];
			for (const [a, b] of [
				[1, 0],
				[n - 1, 0],
				[0, 1],
				[0, n - 1]
			] as const) {
				const next = ((j + b) % n) * n + ((i + a) % n);
				if (full[next]) {
					full[next] = 0;
					todo.push(next);
				}
			}
		}
		out.push(2 * Math.sqrt((size * cell * cell) / Math.PI));
	}
	return sorted(out);
}

test('fair weather has many scraps, some clouds and few giants, over a power of ten in size', () => {
	const all = widths(madeOf('clear'));
	expect(all.length).toBeGreaterThan(40);
	expect(all.at(-1)! / all[0]!).toBeGreaterThan(10);
	const more = (than: number) => all.filter((w) => w > than).length;
	// On satellite pictures twice the width is a third to a tenth as many.
	expect(more(200) / more(400)).toBeWithin(1.5, 10);
	expect(more(400) / more(800)).toBeWithin(1.5, 10);
	expect(more(800)).toBeGreaterThan(3);
	const [first, last] = [heaps()[0]!, heaps()[500]!];
	expect(first.r / last.r).toBeGreaterThan(10);
});

test('clouds stand in groups with wide blue between them', () => {
	const f = madeOf('clear');
	const n = 6;
	const shares = Array.from({ length: n * n }, (_, p) => {
		let hit = 0;
		for (let i = 0; i < 60; i++) {
			const x = (((i * 0.754877) % 1) + (p % n)) * (SPAN / n);
			const z = (((i * 0.56984) % 1) + Math.floor(p / n)) * (SPAN / n);
			if (lossOver(f, x, z) > 0.7) hit++;
		}
		return hit / 60;
	});
	// Of 36 squares two kilometres wide some are all but empty and some are half full.
	expect(shares.filter((s) => s < 0.05).length).toBeGreaterThan(6);
	expect(Math.max(...shares)).toBeGreaterThan(0.35);
});

test('all heaps stand on one floor', () => {
	for (const weather of ['clear', 'cloudy'] as const) {
		const f = madeOf(weather);
		const floors: number[] = [];
		for (let i = 0; i < 3000 && floors.length < 150; i++) {
			const [x, z] = [((i * 0.754877) % 1) * SPAN, ((i * 0.56984) % 1) * SPAN];
			if (lossOver(f, x, z) < 3) continue;
			let y = f.base;
			while (cloudAt(stuff, f, x, y, z) < 0.1) y += 5;
			floors.push(y - f.base);
		}
		expect(floors.length).toBeGreaterThan(80);
		expect(middle(floors)).toBeLessThan(50);
		expect(floors[Math.floor(floors.length * 0.85)]!).toBeLessThan(110);
	}
});

test('a growing side has a sharp edge, an old one thins out into the air', () => {
	const f = madeOf('cloudy');
	const { map } = stuff;
	const [young, old]: [number[], number[]] = [[], []];
	for (let i = 0; i < 4000; i++) {
		const [x, z] = [((i * 0.754877) % 1) * SPAN, ((i * 0.56984) % 1) * SPAN];
		const y = f.base + 160 + (i % 4) * 60;
		if (cloudAt(stuff, f, x, y, z) > 0) continue;
		// From clear air into the cloud, until 95 of 100 parts of the light behind it are gone.
		let [loss, first, last] = [0, NaN, NaN];
		for (let s = 0; s < 500 && Number.isNaN(last); s += 4) {
			loss += cloudAt(stuff, f, x + s, y, z) * f.dense * 4;
			if (Number.isNaN(first) && loss > 0.05) first = s;
			if (loss > 3) last = s;
		}
		if (Number.isNaN(last)) continue;
		const at =
			(Math.floor((z / SPAN) * 512) * 512 + (Math.floor(((x + first) / SPAN) * 512) % 512)) * 4;
		const age = map[at + 3]! / 255;
		if (age < 0.25) young.push(last - first);
		if (age > 0.75) old.push(last - first);
	}
	expect(Math.min(young.length, old.length)).toBeGreaterThan(25);
	// In degrees for an eye three kilometres away.
	const degrees = (metres: number) => (Math.atan(metres / 3000) * 180) / Math.PI;
	expect(degrees(middle(young))).toBeWithin(0.8, 2.6);
	expect(middle(old)).toBeGreaterThan(middle(young) * 1.35);
});

test('the lit side is near white and never flat, the floor a soft grey as in photographs', () => {
	const f = madeOf('clear');
	// How much cloud stands over the floors one sees: the loss over every place with a real cloud.
	const over: number[] = [];
	for (let i = 0; i < 2000; i++) {
		const loss = lossOver(f, ((i * 0.754877) % 1) * SPAN, ((i * 0.56984) % 1) * SPAN);
		if (loss > 3) over.push(loss);
	}
	const usual = middle(over);
	const light = new Light(new Scene());
	light.clouded = () => true;
	for (const hour of [10, 13, 16]) {
		const air = airFor('summer', 'clear', hour, sunAt(DAY.summer, hour));
		light.set(air);
		const luma = (c: { r: number; g: number; b: number }) =>
			0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
		const from = {
			sun: luma(sky.uHigh.value),
			sky: luma(sky.uFill.value),
			ground: luma(sky.uBounce.value),
			held: cloud.uHeld.value
		};
		// The film's own exposure (develop.ts), with a sky in the picture that shuts the lens a little.
		const shown = (v: number) => greyOf(v * light.exposure * 3.05 * 0.8);
		const lit = shown(brightOf(from, { shade: 0.4, up: 0.3, h: 0.7 }));
		const crease = shown(brightOf(from, { shade: 2.5, up: 2, h: 0.6 }));
		const floor = shown(brightOf(from, { shade: usual, up: usual, h: 0.05 }));
		// isar-jun24-b, neuh-2006: 0.93 where the sun falls, 0.6 to 0.7 on the floors.
		expect(lit).toBeWithin(0.86, 0.97);
		expect(lit - crease).toBeGreaterThan(0.05);
		expect(floor / lit).toBeWithin(0.55, 0.8);
	}
});

test('the floor of a cloud is brighter than the blue beside it, as in every photograph', () => {
	const light = new Light(new Scene());
	light.clouded = () => true;
	const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
	for (const hour of [10, 13, 16]) {
		const sun = sunAt(DAY.summer, hour);
		light.set(airFor('summer', 'clear', hour, sun));
		const of = (c: { r: number; g: number; b: number }) => luma(c.r, c.g, c.b);
		const [lamp, above, below] = [sky.uHigh.value, sky.uFill.value, sky.uBounce.value];
		const from = { sun: of(lamp), sky: of(above), ground: of(below), held: cloud.uHeld.value };
		const floor = brightOf(from, { shade: 12, up: 12, h: 0.05 });
		// Twenty degrees up, away from the sun.
		const [x, z] = [sun.dir[0], sun.dir[2]].map(
			(v) => (-v / Math.hypot(sun.dir[0], sun.dir[2])) * 0.94
		);
		const blue = skyRadiance([x!, 0.342, z!], sun.dir, [0, 0, 0], 10);
		const [r, g, b] = blue.map((v, i) => v * light.gain[i]! * BEHIND) as [number, number, number];
		expect(floor / luma(r, g, b)).toBeWithin(1, 4);
	}
});

test('veils are strands, much longer than wide, and leave most of the sky blue', () => {
	const size = 512;
	const picture = veilPicture(size);
	const at = (i: number, j: number, channel: number) =>
		picture[((j % size) * size + (i % size)) * 2 + channel]! / 255;
	let [along, across, full] = [0, 0, 0];
	for (let k = 0; k < 20000; k++) {
		const [i, j] = [(k * 193) % size, (k * 317) % size];
		along += Math.abs(at(i + 8, j, 0) - at(i, j, 0));
		across += Math.abs(at(i, j + 2, 0) - at(i, j, 0));
		full += at(i, j, 0) * at(i, j, 1) > 0.35 ? 1 : 0;
	}
	// Eight steps along a strand change less than two across it: it is over four times as long.
	expect(along).toBeLessThan(across);
	expect(full / 20000).toBeWithin(0.05, 0.4);
});

test('clouds that drift out of the field come back into it without a jump', () => {
	for (const span of [BILLOW, CURL, CURL / 4.4]) {
		const turns = SPAN / span;
		expect(Math.abs(turns - Math.round(turns))).toBeLessThan(1e-9);
	}
	// The small billows climb by five of their blocks before they start again (clouds.ts).
	expect(Math.abs((5 * CURL) / (CURL / 4.4) - 22)).toBeLessThan(1e-9);
});
