// Holds the sound of the city against what is known of sound: partials of bells, the pace of steps
// and joints, the speed of sound, how loud things are, and that the same second sounds the same.
// It cannot tell whether anything is beautiful: nobody has listened yet.
import { expect, test } from 'bun:test';
import { aloneAt, heardAlone } from '../engine/sound/alone';
// The city, films, steps and the page are held in files of their own.
import '../engine/sound/checks/city';
import '../engine/sound/checks/film';
import '../engine/sound/checks/page';
import '../engine/sound/checks/walk';
import { strikesOf, TOWERS } from '../engine/sound/clock';
import { echoOf, type RoomName } from '../engine/sound/echo';
import { newMix } from '../engine/sound/kit';
import { bandsOf, loudnessOf, peakOf, shape } from '../engine/sound/measure';
import { OWN, soundOf, waveOf } from '../engine/sound/one';
import { Place } from '../engine/sound/place';
import { render, type Score } from '../engine/sound/render';
import { type Heard, ROWS } from '../engine/sound/rows';
import { HELD, quiet } from '../engine/sound/scene';
import { SCENES } from '../engine/sound/scenes';
import { Teller } from '../engine/sound/sources';

const RATE = 48000;
const LONG = 120_000;
const take = (name: string, from: number, seconds: number) =>
	render(SCENES[name]!, { from, seconds, rate: RATE, echo: false });
const near = (score: Score, seconds: number) =>
	render(score, { seconds, rate: RATE, echo: false }).near;

test(
	'the same second sounds the same, wherever one begins',
	() => {
		const whole = take('rain-with-suitcase', 0, 1.5);
		const late = take('rain-with-suitcase', 1, 0.5);
		let [apart, all] = [0, 0];
		for (let i = 0; i < RATE / 2; i++) {
			apart += (whole.left[RATE + i]! - late.left[i]!) ** 2;
			all += late.left[i]! ** 2;
		}
		expect(all).toBeGreaterThan(0);
		expect(apart / all).toBeLessThan(1e-3);
	},
	LONG
);

test(
	'rain is a broad hiss of drops, louder in a storm, and no two seconds repeat',
	() => {
		const rain = take('rain', 0, 2);
		const storm = take('storm-rain', 0, 1);
		const [a, b] = [loudnessOf(rain.near, RATE), loudnessOf(storm.near, RATE)];
		expect(a).toBeGreaterThan(46);
		expect(a).toBeLessThan(60);
		expect(b - a).toBeGreaterThan(5);
		const [low, , high] = bandsOf(rain.left, RATE, [100, 700, 1500, 9000]);
		expect(high!).toBeGreaterThan(low! * 2);
		let same = 0;
		let own = 0;
		for (let i = 0; i < RATE; i++) {
			same += rain.left[i]! * rain.left[i + RATE]!;
			own += rain.left[i]! ** 2;
		}
		expect(Math.abs(same / own)).toBeLessThan(0.05);
	},
	LONG
);

/** What goes on evenly must come out as loud as its row says; what comes and goes, roughly. */
const STEADY: readonly Heard[] = [
	...(['step', 'case', 'tram', 'car', 'bus', 'bike', 'train'] as const),
	...(['fall', 'fountain', 'murmur', 'table'] as const)
];
for (const kind of STEADY)
	test(
		`one metre away, ${kind} is as loud as its row says`,
		() => {
			const db = loudnessOf(heardAlone(kind, 3).near, RATE);
			expect(Math.abs(db - ROWS.level[kind])).toBeLessThan(3.5);
		},
		LONG
	);

test(
	'a bell has the partials of a church bell, and its hum outlasts its strike',
	() => {
		const sound = near(aloneAt('bell'), 4.1);
		for (const [part, from, to] of [
			[0.5, 100, 130],
			[1, 220, 245],
			[1.2, 268, 292],
			[2, 445, 490]
		] as const)
			expect(peakOf(sound, RATE, from, to) / 233).toBeCloseTo(part, 1);
		const share = (at: number) => {
			const [hum, high] = bandsOf(
				sound.subarray(at * RATE, (at + 0.7) * RATE),
				RATE,
				[90, 150, 4000]
			);
			return hum! / high!;
		};
		expect(share(3.2)).toBeGreaterThan(share(0.25) * 2);
	},
	LONG
);

test(
	'a bell far away is heard later, 343 metres a second',
	() => {
		const first = (z: number) => {
			const score = aloneAt('bell', () => ({ z, louder: 40 }), 3);
			const waves = shape(near(score, 1.6), RATE, 0.005);
			return waves.findIndex((h) => h > Math.max(...waves) * 0.3) * 0.005;
		};
		expect(first(-240) - first(-1)).toBeCloseTo(239 / 343, 1);
	},
	LONG
);

test('every tower counts the hour, and no two of them together', () => {
	const clock = { hour: 9.9, at: 0, pace: 1 / 3600 };
	const starts = TOWERS.map((tower) => {
		const { hour, quarter } = strikesOf(tower, clock, 0, 700);
		expect(hour).toHaveLength(10);
		expect(quarter).toHaveLength(4);
		expect(quarter.at(-1)!).toBeLessThan(hour[0]!);
		return quarter[0]!;
	}).sort((a, b) => a - b);
	for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThan(1);
	// At a quarter past there is one stroke of the small bell and none of the large one.
	const past = strikesOf(TOWERS[0]!, { ...clock, hour: 10.24 }, 0, 100);
	expect([past.hour.length, past.quarter.length]).toEqual([0, 1]);
});

/** Seconds between the beats one hears, from how well the sound's height fits itself later on. */
function beatOf(sound: Float32Array, from: number, to: number): number {
	const h = shape(sound, RATE, 0.004);
	const mean = h.reduce((a, b) => a + b, 0) / h.length;
	let [best, at] = [Number.NEGATIVE_INFINITY, 0];
	for (let lag = Math.round(from / 0.004); lag <= to / 0.004; lag++) {
		let fit = 0;
		for (let i = 0; i + lag < h.length; i++) fit += (h[i]! - mean) * (h[i + lag]! - mean);
		fit /= h.length - lag;
		if (fit > best) [best, at] = [fit, lag * 0.004];
	}
	return at;
}

test(
	'a trolley case knocks at every joint, faster when it is pulled faster',
	() => {
		const beat = (pace: number) => {
			const score = aloneAt('case', (t) => ({ a: pace, b: pace * t, c: 0, e: 0 }));
			return beatOf(near(score, 5), 0.15, 1);
		};
		const { joint } = ROWS.ground.stone;
		expect(Math.abs(beat(1.3) - joint / 1.3)).toBeLessThan(0.05);
		expect(Math.abs(beat(0.8) - joint / 0.8)).toBeLessThan(0.08);
	},
	LONG
);

test(
	'the hum of a tram rises in step with its speed',
	() => {
		const tone = (v: number) => {
			const score = aloneAt('tram', (t) => ({ a: v, b: 1, e: 300 + v * t }));
			return peakOf(near(score, 3).subarray(RATE), RATE, 40 * v, 75 * v);
		};
		expect(tone(8) / tone(4)).toBeCloseTo(2, 1);
	},
	LONG
);

test(
	'a car on a wet road hisses',
	() => {
		const high = (c: number) =>
			bandsOf(
				near(
					aloneAt('car', () => ({ c })),
					1.5
				),
				RATE,
				[3000, 12000]
			)[0]!;
		expect(10 * Math.log10(high(1) / high(0))).toBeGreaterThan(6);
	},
	LONG
);

test(
	'snow swallows what is far away',
	() => {
		const teller = new Teller();
		const at = (snow: number): Score => ({
			...{ about: '', lasts: 2 },
			at(time) {
				const scene = { ...quiet(), hum: -40, wind: 0.01, time, snow };
				teller.begin();
				teller.say({ kind: 'car', id: 1, x: 0, y: 1, z: -60, a: 8, d: 2, e: 1 }, scene);
				return teller.word(scene);
			}
		});
		expect(loudnessOf(near(at(0), 1), RATE) - loudnessOf(near(at(1), 1), RATE)).toBeGreaterThan(4);
	},
	LONG
);

/** Seconds until a room's answer has lost sixty decibels, from its first thirty. */
function diesIn(name: RoomName): number {
	const { left } = echoOf(name, RATE);
	const all = left.reduce((sum, x) => sum + x * x, 0);
	let rest = all;
	let from = 0;
	for (let i = 0; i < left.length; i++) {
		rest -= left[i]! ** 2;
		if (!from && rest < all * 10 ** -0.5) from = i;
		if (rest < all * 10 ** -3.5) return ((i - from) / RATE) * 2;
	}
	return Number.POSITIVE_INFINITY;
}

test(
	'a cathedral rings for seconds, a street barely, a cabin not at all',
	() => {
		const [church, street, cabin] = [diesIn('cathedral'), diesIn('street'), diesIn('cabin')];
		expect(church).toBeGreaterThan(4);
		expect(church).toBeLessThan(9);
		expect(street).toBeLessThan(2);
		expect(cabin).toBeLessThan(0.5);
	},
	LONG
);

test(
	'the sound thread runs the same code to the letter, also when the page is made small',
	async () => {
		const built = await Bun.build({
			entrypoints: [new URL('../engine/sound/text.ts', import.meta.url).pathname],
			...{ minify: true, target: 'browser' as const }
		});
		const file = URL.createObjectURL(new Blob([await built.outputs[0]!.text()]));
		const small = (await import(file)) as typeof import('../engine/sound/text');
		const plain = await import('../engine/sound/text');
		const score = SCENES['beer-garden']!;
		const play = (mix: ReturnType<typeof newMix>) => {
			const [l, r, w] = [0, 1, 2].map(() => new Float32Array(960));
			const kept = new Float32Array(960 * 20);
			for (let i = 0; i < 20; i++) {
				mix.tell(score.at(i / 50), true);
				mix.render(l!, r!, w!, 960);
				kept.set(l!, i * 960);
			}
			return kept;
		};
		const direct = play(newMix(RATE));
		expect(Math.max(...direct)).toBeGreaterThan(0.001);
		for (const text of [plain.mixText(), small.mixText()]) {
			// Nothing of this file is in reach there, as on the sound thread.
			const make = new Function(`return ${text}`)() as typeof newMix;
			expect(play(make(RATE))).toEqual(direct);
		}
		expect(() => new Function(small.threadText())).not.toThrow();
	},
	LONG
);

test('never more than two dozen lasting voices, the loudest first, and the rest hums', () => {
	const teller = new Teller();
	const scene = { ...quiet(), hum: 30 };
	teller.begin();
	for (let i = 0; i < 200; i++)
		teller.say({ kind: 'car', id: i, x: 5 + i, y: 0, z: 0, a: 8 }, scene);
	const word = teller.word(scene);
	expect(word.holds).toBe(HELD);
	expect(HELD).toBeLessThan(30);
	expect(word.scene.hum).toBeGreaterThan(32);
});

test('walls make streets, yards and squares, and hide what is behind them', () => {
	const box = (list: number[][]) => (x: number, z: number) =>
		list.some(([a, b, c, d]) => x > a! && x < b! && z > c! && z < d!) ? 18 : null;
	const place = (list: number[][]) => new Place({ roof: box(list) }, () => 0);
	const street = place([
		[-200, 200, -30, -8],
		[-200, 200, 8, 30]
	]);
	expect(street.room(0, 0, 1.7)).toBe('street');
	expect(street.room(0, 0, 60)).toBe('field');
	const ear = { x: 0, y: 1.7, z: 0 };
	expect(street.between(ear, 0, 1, -40)).toBe(1);
	expect(street.between(ear, 40, 1, 0)).toBe(0);
	expect(place([]).room(0, 0, 1.7)).toBe('field');
});

test(
	'a row of numbers is a sound of its own, and a node for the page',
	() => {
		for (const row of Object.values(OWN)) {
			const wave = waveOf(row, 3, 24000, 4);
			expect(wave.every(Number.isFinite)).toBe(true);
			const peak = wave.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
			expect(peak).toBeGreaterThan(0.02);
			expect(peak).toBeLessThan(4);
		}
		// As much of a page's sound as the slot needs.
		const calls: string[] = [];
		const node = (name: string) =>
			new Proxy({} as Record<string, unknown>, {
				get: (own, key) =>
					own[key as string] ?? ((..._: unknown[]) => calls.push(`${name}.${String(key)}`)),
				set: (own, key, value) => {
					own[key as string] = value;
					return true;
				}
			});
		const page = {
			sampleRate: 8000,
			createBuffer: () => node('buffer'),
			createBufferSource: () => node('source'),
			createPanner: () => node('panner')
		};
		soundOf(OWN.drip!, 1, page as unknown as BaseAudioContext);
		expect(calls).toEqual(['buffer.copyToChannel', 'source.connect', 'source.start']);
	},
	LONG
);
