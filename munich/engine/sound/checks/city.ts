// The second half of the gate, gates/sound.test.ts, which imports it: what the rooms, the ears and
// the whole city are held against. No page ever loads this file.
import { expect, test } from 'bun:test';
import { PerspectiveCamera } from 'three';
import type { Layer } from '../../../film/types';
import { airFor } from '../../air';
import { DAY, sunAt } from '../../sun';
import { aloneAt } from '../alone';
import { ringing, TOWERS } from '../clock';
import { answering } from '../echo';
import type { City } from '../../city';
import type { Frame, Part } from '../../part';
import type { Baked } from '../../parts';
import type { Rooms } from '../../rooms';
import type { Under } from '../../under';
import { CitySound, extraOf } from '../join';
import { bandsOf, loudnessOf } from '../measure';
import { render, type Score } from '../render';
import { type Heard, KINDS } from '../rows';
import { AT, quiet, WIDE } from '../scene';
import { quietCity } from '../scenes/shot';
import { Teller } from '../sources';

const RATE = 48000;
const LONG = 120_000;
const near = (score: Score, seconds: number) =>
	render(score, { seconds, rate: RATE, echo: false }).near;

test('the ears turn down when a bell arrives, not when it is struck, and let go as it fades', () => {
	const tower = TOWERS[1]!;
	const here = { x: tower.x + 686, y: tower.y, z: tower.z };
	const clock = { hour: 13, at: 100, pace: 1 / 3600 };
	const teller = new Teller();
	const earAt = (time: number) => {
		const { sources } = ringing(clock, time, here, [tower]);
		const scene = { ...quiet(), x: here.x, z: here.z, hum: 40, time };
		teller.begin();
		for (const source of sources) teller.say(source, scene);
		return teller.word(scene).scene.ear;
	};
	const { tolls } = ringing(clock, 125, here, [tower]);
	const [first, last] = [tolls[0]!.strikes[0]!, tolls.at(-1)!.strikes.at(-1)!];
	const still = earAt(first - 60);
	expect(earAt(first + 1.8)).toBeCloseTo(still, 1);
	expect(earAt(first + 2.3)).toBeLessThan(still - 2.5);
	expect(earAt(last + 2 + 25)).toBeGreaterThan(still - 1);
});

test.each([
	['station', 30],
	['street', 9]
] as const)(
	'in a %s the ears expect as loud a sound as the walls make it',
	(room, far) => {
		const teller = new Teller();
		const score: Score = {
			...{ about: '', lasts: 9 },
			at(time) {
				const scene = { ...quiet(), ...answering(room), hum: -40, wind: 0.01, time };
				teller.begin();
				teller.say({ kind: 'fall', id: 1, x: 0, y: 1, z: -far, a: 1 }, scene);
				const word = teller.word(scene);
				word.scene.ear = -10;
				return word;
			}
		};
		const { left } = render(score, { seconds: 2, from: 4, rate: RATE });
		expect(Math.abs(loudnessOf(left, RATE) + 10 - teller.heard)).toBeLessThan(3);
	},
	LONG
);

test('nor do they shrink from a thunder that has not come yet', () => {
	const earAt = (a: number) => {
		const teller = new Teller();
		const scene = { ...quiet(), hum: 40, time: 0 };
		teller.say({ kind: 'thunder', id: 1, x: 0, y: 60, z: -100, a, b: 1, louder: 34 }, scene);
		return teller.word(scene).scene.ear;
	};
	expect(earAt(0.5)).toBeLessThan(earAt(-0.2) - 10);
	expect(earAt(19)).toBeGreaterThan(earAt(-0.2) - 3);
});

test.each([
	['street', 3.5],
	['station', 8],
	['cathedral', 8]
] as const)(
	'a %s answers what sounds far beyond it by no more than what arrives',
	(room, most) => {
		const teller = new Teller();
		const far: Score = {
			...{ about: '', lasts: 3 },
			at(time) {
				const scene = { ...quiet(), ...answering(room), hum: -40, wind: 0.01, time };
				teller.begin();
				teller.say({ kind: 'fall', id: 1, x: 0, y: 1, z: -200, a: 1, louder: 20 }, scene);
				return teller.word(scene);
			}
		};
		const [plain, answered] = [false, true].map((echo) =>
			loudnessOf(render(far, { seconds: 2, from: 3, rate: RATE, echo }).left, RATE)
		);
		expect(answered! - plain!).toBeLessThan(most);
	},
	LONG
);

test(
	'a murmur has the spectrum of speech, and eighty people are louder than ten, not brighter',
	() => {
		// The long-term average of speech in octaves from 125 Hz to 8 kHz, against the one at 500.
		const speech = [-5, -1.8, 0, -6.7, -11.6, -15.9, -18];
		const loud = [10, 80].map((a) => {
			const heard = near(
				aloneAt('murmur', () => ({ a, b: 0.6 }), 5),
				5
			);
			const bands = bandsOf(heard, RATE, [88, 177, 354, 707, 1414, 2828, 5657, 11314]);
			bands.forEach((power, i) => {
				const apart = 10 * Math.log10(power / bands[2]!) - speech[i]!;
				expect(Math.abs(apart), `${a} people, octave ${i}: ${apart}`).toBeLessThan(5);
			});
			return loudnessOf(heard, RATE);
		});
		expect(loud[1]! - loud[0]!).toBeGreaterThan(6);
	},
	LONG
);

/** Never called: they only fail to compile when the engine and its sound no longer fit. */
export const made = (city: City, baked: Baked, parts: Part[]) =>
	new CitySound({ walls: city.walls!, height: city.height, props: baked.props.arrays }, parts);
export const told = (
	sound: CitySound,
	frame: Frame,
	[rooms, under]: [Rooms, Under],
	all: Layer[]
) => sound.tell(frame, rooms, under, all);

test('indoors, below and in a train other walls answer', () => {
	expect(extraOf()).toEqual({});
	expect(extraOf(undefined, { below: true, inside: {} }).room).toBe('station');
	expect(extraOf(undefined, { below: true, inside: null }).room).toBe('tunnel');
	const church = (past: number) =>
		extraOf({ inside: { room: { name: 'frauenkirche' } }, past }) as { room: string; door: number };
	expect(church(20).room).toBe('cathedral');
	expect(church(1).door).toBeGreaterThan(church(20).door * 5);
});

test(
	'the real city is heard: people, water and bells around a place, within a millisecond a frame',
	() => {
		const { ears, height } = quietCity();
		const camera = new PerspectiveCamera();
		camera.position.set(0, height(0, 20) + 1.7, 20);
		camera.updateMatrixWorld();
		const airs = [14.4, 12].map((hour) => airFor('summer', 'clear', hour, sunAt(DAY.summer, hour)));
		const hear = (time: number, air = airs[1]!) =>
			ears.hear({ time, dt: 1 / 60, camera, above: 1.7, air });
		const kinds = new Set<Heard>();
		const note = (list: Float32Array, count: number) => {
			for (let i = 0; i < count; i++) kinds.add(KINDS[list[i * WIDE + AT.kind]!]!);
		};
		// In the afternoon there are people and water; at noon the bells drown nearly all of them.
		const quarter = hear(25, airs[0]);
		note(quarter.held, quarter.holds);
		note(quarter.struck, quarter.strikes);
		for (const kind of ['step', 'murmur', 'fountain'] as const) expect(kinds).toContain(kind);
		expect(kinds).not.toContain('bell');
		for (let f = 0; f < 300; f++) hear(20 + f / 60);
		const word = hear(25);
		note(word.held, word.holds);
		expect(kinds).toContain('bell');
		// Cars may not drive here, and one hears none.
		expect(kinds).not.toContain('car');
		const first = word.held.slice(0, word.holds * WIDE);
		hear(40);
		expect(hear(25).held.slice(0, first.length)).toEqual(first);
		// Processor time, not the clock on the wall: other programs may be at work. And of twelve
		// stretches the quickest, or a machine that tidies up or slows down once would be the judge.
		const costs = Array.from({ length: 12 }, (_, k) => {
			const start = process.cpuUsage();
			for (let f = 0; f < 50; f++) hear(25 + (k * 50 + f) / 60);
			const { user, system } = process.cpuUsage(start);
			return (user + system) / 50 / 1000;
		});
		expect(Math.min(...costs)).toBeLessThan(1);
	},
	LONG
);
