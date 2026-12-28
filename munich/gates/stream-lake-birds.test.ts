// The ways of two hundred birds are a table that a phone holds for as long as somebody is at the
// lake. It takes two bytes a number, and once every way is found nobody keeps what finding it took.
import { expect, test } from 'bun:test';
import { KINDS } from '../engine/lake/life/birds/list';
import { FINENESS, modelOf } from '../engine/lake/life/birds/model';
import { STEPS, stocked } from '../engine/lake/life/birds/stock';
import { trace } from '../engine/lake/life/ways/flock';
import { known, remember } from '../engine/lake/life/ways/known';
import { RESIDENTS } from '../engine/lake/life/ways/residents';
import { kept, newHere, PER_SAMPLE, SAMPLES, told, whereIs } from '../engine/lake/life/ways/track';
import { BOX, groundAt, LEVEL, toBank } from '../engine/lake/place';

test('a way kept in two bytes a number is the way that was found, to a fingertip', () => {
	const at = new Float32Array(SAMPLES * PER_SAMPLE);
	for (let i = 0; i < SAMPLES; i++)
		at.set(
			[1500 + 260 * Math.sin(i / 90), -2400 + i / 10, 482.5, -i / 40, i * 0.31, i % 2],
			i * PER_SAMPLE
		);
	const way = kept(at);
	expect(way.list.byteLength).toBe(SAMPLES * PER_SAMPLE * 2);
	// Half a step of a way as long as the lake is four millimetres.
	const most = [0.0045, 0.0045, 0.0001, 0.0005, 0.0045, 0];
	for (let i = 0; i < SAMPLES; i++)
		for (let n = 0; n < PER_SAMPLE; n++)
			expect(Math.abs(told(way, i, n) - at[i * PER_SAMPLE + n]!)).toBeLessThanOrEqual(most[n]!);
});

test('what a flock asked of the ground is forgotten when its way is found, and heard again the same', () => {
	let [asked, bytes] = [0, 0];
	const ask = remember(
		(x, z) => {
			asked++;
			return Math.sin(x) + z;
		},
		{ minX: 0, minZ: 0, maxX: 90, maxZ: 90 },
		0.5,
		(more) => void (bytes += more)
	);
	const first = ask(3.3, 4.1);
	expect([asked, bytes]).toEqual([4, 4096]);
	expect(ask(3.3, 4.1)).toBe(first);
	expect(asked).toBe(4);
	ask.forget();
	expect(ask(3.3, 4.1)).toBe(first);
	expect([asked, bytes]).toEqual([8, 8192]);

	const ground = known({ toBank, height: groundAt, level: LEVEL }, BOX);
	const swans = RESIDENTS.find(({ name }) => name === 'swans')!;
	const [here, again] = [newHere(), newHere()];
	const [before] = trace(swans, ground);
	ground.forget();
	const [after] = trace(swans, ground);
	whereIs(before!, 77.3, here);
	whereIs(after!, 77.3, again);
	expect(again).toEqual(here);
});

test('a bird is made one part of its body after the other, and is the same bird', () => {
	const work = stocked(KINDS);
	let steps = 0;
	let made = work.next();
	for (; !made.done; made = work.next()) steps++;
	// Whoever counts them beforehand (lifeJobs) has them all with one more.
	expect(steps).toBe(KINDS.length * FINENESS.length * STEPS);
	expect(STEPS).toBeGreaterThanOrEqual(5);
	const { triangles } = made.value;
	for (const kind of KINDS)
		expect(triangles[kind.name]).toEqual(FINENESS.map((fine) => modelOf(kind, fine).triangles));
});
