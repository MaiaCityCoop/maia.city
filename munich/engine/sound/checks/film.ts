// Films: that a cut in the live player is a cut for the ears too, that what is not in the picture is
// not heard, that any second sounds the same whenever one begins, and that all come out equally loud.
import { expect, test } from 'bun:test';
import { PerspectiveCamera } from 'three';
import type { Layer, Season, Weather } from '../../../film/types';
import { airFor } from '../../air';
import type { Quality } from '../../part';
import { DAY, sunAt } from '../../sun';
import { Cuts } from '../cut';
import type { Moment } from '../ears';
import { newMix } from '../kit';
import { bentOf, FILM, levelled, lufsOf, peakOf } from '../level';
import type { Told } from '../mixer';
import { render } from '../render';
import { type Heard, KINDS } from '../rows';
import { AT, WIDE } from '../scene';
import { SCENES } from '../scenes';
import { type Quiet, quietCity, scoreOfShot } from '../scenes/shot';

const RATE = 48000;
const LONG = 240_000;
type V3 = [number, number, number];

let city: Quiet | undefined;
/** Reading the map takes a while, so all of these share one city. */
export const town = () => (city ??= quietCity());

type Place = { eye: V3; look: V3; air: Moment['air'] };
const place = (eye: V3, look: V3, season: Season, weather: Weather, hour: number): Place => ({
	...{ eye, look },
	air: airFor(season, weather, hour, sunAt(DAY[season], hour))
});
/** A frame of the page: a camera at a place, a second of the player. */
export function frameAt(
	{ eye, look, air }: Place,
	time: number,
	quality: Quality = 'high'
): Moment {
	const { height } = town();
	const camera = new PerspectiveCamera();
	camera.position.set(eye[0], eye[1] + height(eye[0], eye[2]), eye[2]);
	camera.lookAt(look[0], look[1] + height(look[0], look[2]), look[2]);
	camera.updateMatrixWorld();
	return { time, dt: 1 / 60, camera, above: eye[1], air, quality };
}

const SNOW = place([-250, 1.7, 60], [-200, 2, 60], 'winter', 'snow', 3);
const RING = place([-575, 1.7, -180], [-600, 3, -300], 'summer', 'storm', 17.3);
const NOON = place([0, 1.7, 20], [0, 1.7, -20], 'summer', 'clear', 12);

/** Plays as the page does, sixty pictures a second whose time runs on through every cut. */
function live(from: number, seconds: number, at: (time: number) => Place): Float32Array {
	const [mix, n] = [newMix(RATE), RATE / 60];
	const [left, right, walls] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
	const out = new Float32Array(seconds * RATE);
	for (let f = 0; f < seconds * 60; f++) {
		mix.tell(town().ears.hear(frameAt(at(from + f / 60), from + f / 60)));
		mix.render(left, right, walls, n);
		out.set(left, f * n);
	}
	return out;
}
const loud = (wave: Float32Array, from: number, to: number) => {
	const part = wave.subarray(from * RATE, to * RATE);
	return 10 * Math.log10(part.reduce((sum, x) => sum + x * x, 1e-12) / part.length);
};

test.each([
	['a storm on the ring and a night in the snow', RING, SNOW, 40],
	// Some seconds after a clap of thunder that whoever stood there still has in their ears.
	['a night in the snow and a storm on the ring', SNOW, RING, 52]
] as const)(
	'after a cut between %s the first second is as loud as for somebody who was there',
	(_name, before, after, cut) => {
		const film = live(cut - 1, 2, (time) => (time < cut - 1e-6 ? before : after));
		const there = live(cut - 4, 5, () => after);
		for (const [from, to] of [
			[0.02, 0.3],
			[0.3, 0.6],
			[0.6, 1]
		] as const) {
			const apart = loud(film, 1 + from, 1 + to) - loud(there, 4 + from, 4 + to);
			expect(Math.abs(apart), `${from} to ${to} s: ${apart.toFixed(1)} dB`).toBeLessThan(3);
		}
	},
	LONG
);

test('a cut is a jump in place, weather or hour, and neither a fast flight nor a slow picture', () => {
	const { air } = NOON;
	const cuts = new Cuts();
	const at = (time: number, x: number, above = 2, more = {}) =>
		cuts.at(time, { x, y: above, z: 0 }, above, { ...air, ...more });
	expect(at(10, 0)).toBe(true);
	expect([at(10.02, 1), at(10.3, 20), at(10.32, 21)]).toEqual([false, false, false]);
	expect([at(10.34, 90), at(10.36, 91)]).toEqual([true, false]);
	expect(at(11, 91, 2, { rain: 0.6 })).toBe(true);
	expect(at(11.4, 91, 2, { rain: 0.6, hour: 3 })).toBe(true);
	// From 600 metres up the view glides fast, and nothing is cut.
	expect(at(12, 91, 600)).toBe(true);
	expect([at(12.5, 130, 600), at(12.52, 170, 590)]).toEqual([false, false]);
	expect(at(5, 170, 590)).toBe(true);
});

const kindsIn = ({ held, holds, struck, strikes }: Told): Heard[] => {
	const kinds = (list: Float32Array, count: number) =>
		Array.from({ length: count }, (_, i) => KINDS[list[i * WIDE + AT.kind]!]!);
	return [...kinds(held, holds), ...kinds(struck, strikes)];
};

test(
	'a film with a bare map has no cars, no steps, no bells and no birds in its sound',
	() => {
		const shot = (layers: Layer[]) => ({
			...{ id: 'gate', place: 'Marienplatz', lasts: 10, layers, cues: [] },
			world: { hour: 11.99, season: 'summer' as const, weather: 'clear' as const },
			keys: [{ eye: [0, 1.7, 20] as V3, look: [0, 1.7, -20] as V3 }]
		});
		const heard = (layers: Layer[]) => {
			const score = scoreOfShot(shot(layers), 0, town());
			return new Set([2, 5, 8].flatMap((second) => kindsIn(score.at(second))));
		};
		expect([...heard(['map'])]).toEqual([]);
		const all = heard(['map', 'blocks', 'trees', 'traffic', 'people']);
		for (const kind of ['step', 'murmur', 'swift'] as const) expect(all).toContain(kind);
		expect(heard(['map', 'blocks'])).not.toContain('step');
		// The city that grows during a shot is heard from the second it stands there.
		const grows = scoreOfShot(
			{ ...shot(['map']), changes: [{ at: 5, layers: ['map', 'people'] }] },
			...([0, town()] as const)
		);
		expect(kindsIn(grows.at(4))).toEqual([]);
		expect(kindsIn(grows.at(6))).toContain('step');
	},
	LONG
);

test.each([
	['rain-with-suitcase', 4],
	['beer-garden', 4],
	['tram', 10],
	['wet-road', 4],
	['underground', 14]
] as const)(
	'%s: any second is the same wave, whenever one begins to listen',
	(name, second) => {
		const plain = { rate: RATE, echo: false, bent: false };
		const early = render(SCENES[name]!, { from: second - 2, seconds: 3, ...plain }).left;
		const late = render(SCENES[name]!, { from: second, seconds: 1, ...plain }).left;
		let [both, a, b] = [0, 0, 0];
		for (let i = 0; i < RATE; i++) {
			const [x, y] = [early[2 * RATE + i]!, late[i]!];
			both += x * y;
			a += x * x;
			b += y * y;
		}
		expect(both / Math.sqrt(a * b)).toBeGreaterThan(0.999);
	},
	LONG
);

test('the meter for films reads what the standard says, and a film comes out at its level', () => {
	const tone = (height: number, seconds = 4) =>
		Float32Array.from(
			{ length: seconds * RATE },
			(_, i) => height * Math.sin((6.2832 * 997 * i) / RATE)
		);
	// By the standard's own definition: 997 Hz at full height in one channel is -3.01 LUFS.
	expect(lufsOf([tone(1)], RATE)).toBeCloseTo(-3.01, 1);
	expect(lufsOf([tone(0.1), tone(0.1)], RATE)).toBeCloseTo(-20, 1);
	// A quarter of the rate, caught beside its tops: between the samples it is full.
	const sly = Float32Array.from({ length: 4800 }, (_, i) =>
		Math.sin((Math.PI / 2) * i + Math.PI / 4)
	);
	expect(peakOf([sly])).toBeCloseTo(0, 1);
	const quiet = { left: tone(0.05), right: tone(0.04), near: tone(0) };
	const film = levelled(quiet, RATE);
	expect(film.lufs).toBeCloseTo(FILM.lufs, 0);
	expect(film.peak).toBeLessThanOrEqual(FILM.peak + 0.05);
	expect(film.left[1000]! / film.right[1000]!).toBeCloseTo(1.25, 2);
	// Bells over a still town: rather a little quieter than bent for longer than one overhears.
	const bells = tone(0.01, 10).map((x, i) => (i % (5 * RATE) < 0.4 * RATE ? 80 * x : x));
	const town = levelled({ left: bells, right: bells, near: tone(0) }, RATE);
	expect(town.bent).toBeLessThanOrEqual(0.005);
	expect(town.peak).toBeLessThanOrEqual(FILM.peak + 0.05);
	expect(town.lufs).toBeLessThan(FILM.lufs);
});

test(
	'nothing ducks before a thunder is there, and its crack stands over what rolls after it',
	() => {
		const { left } = render(SCENES.thunder!, { from: 1, seconds: 3, rate: RATE });
		const tenths = Array.from({ length: 30 }, (_, i) => loud(left, i / 10, (i + 1) / 10));
		// The stroke is 220 metres off: struck at a second and a half, heard at 2.1.
		const rain = tenths.slice(0, 11);
		expect(Math.min(...rain)).toBeGreaterThan(Math.max(...rain) - 4);
		const [crack, rolls] = [tenths.slice(11, 14), tenths.slice(17)].map((t) => Math.max(...t));
		expect(crack! - rolls!).toBeGreaterThan(5);
		expect(crack! - rain[5]!).toBeGreaterThan(6);
	},
	LONG
);

test.each([
	['thunder', 1, 5],
	['wet-road', 1, 3],
	['rain-with-suitcase', 4.5, 3],
	['umbrella', 1, 1.5],
	['underground', 17, 3]
] as const)(
	'%s does not run into the ceiling',
	(name, from, seconds) => {
		const { left, right } = render(SCENES[name]!, { from, seconds, rate: RATE });
		expect(bentOf([left, right])).toBeLessThan(0.005);
	},
	LONG
);

test(
	'the sound thread needs a quarter of a core for the busiest square, and a tenth where it must',
	() => {
		const load = (quality: Quality) => {
			const mix = newMix(RATE);
			const block = [0, 1, 2].map(() => new Float32Array(RATE / 60));
			// The calmest of ten seconds: the others also bear what else the machine does.
			const spent = new Array<number>(11).fill(0);
			for (let f = 0; f < 60 * spent.length; f++) {
				const time = 20 + f / 60;
				const word = town().ears.hear(frameAt(NOON, time, quality));
				const start = process.cpuUsage();
				mix.tell(word);
				mix.render(block[0]!, block[1]!, block[2]!, RATE / 60);
				const { user, system } = process.cpuUsage(start);
				spent[Math.floor(f / 60)]! += (user + system) / 1e6;
			}
			return Math.min(...spent.slice(1));
		};
		// The other cores' work only ever adds to it: whoever is over the limit waits for a calmer
		// moment. What truly costs more is over it every time.
		const calmest = (quality: Quality, limit: number) => {
			let least = load(quality);
			for (let i = 0; i < 6 && least >= limit; i++) least = Math.min(least, load(quality));
			return least;
		};
		load('high');
		const [high, low] = [calmest('high', 0.25), calmest('low', 0.1)];
		expect(high, `high: ${(100 * high).toFixed(0)} %`).toBeLessThan(0.25);
		expect(low, `low: ${(100 * low).toFixed(0)} %`).toBeLessThan(0.1);
	},
	LONG
);
