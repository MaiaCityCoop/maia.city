// The sound of a film: how it comes into our storage, what plays when, and that it stays with the
// picture without ever pushing it.
import { expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import type { Shot } from '../src/lib/engine/film';
import { momentAt } from '../src/lib/engine/film';
import { placeOf } from '../src/lib/engine/places';
import { cuesOf, loudness, Player, stepped } from '../src/lib/engine/sound';
import { useLocal } from './helpers/local';

const { run, actors } = useLocal('engine-sound');
const HASH = 'a'.repeat(64);
const shot = (id: string, seconds: number, from = 0, speed = 1): Shot => ({
	...{ id, title: id, seconds, from, speed, fade: 0 },
	keys: [{ id: 'a', t: 0, eye: [0, 2, 4], look: [0, 0, 0], fov: 35 }]
});
const hum = { id: 'hum', lane: 'music' as const, sound: HASH, at: 1, seconds: 4, title: 'Hum' };

test('a sound is fetched from where it was made and kept as ours, and nothing else is', async () => {
	const type = (is: string) => async () =>
		new Response('beep', { headers: { 'content-type': is } });
	try {
		useNetwork(type('audio/mpeg'));
		const kept = await run('engine.sound', { url: 'https://v3.fal.media/files/a/beep.mp3' });
		expect(kept).toEqual({ sound: expect.stringMatching(/^[0-9a-f]{64}$/), size: 4 });
		expect((await run('blob.url', { hash: kept.sound })).url).toBeString();
		const elsewhere = run('engine.sound', { url: 'https://example.org/beep.mp3' });
		await expect(elsewhere).rejects.toThrow('fal.media');
		useNetwork(type('text/html'));
		const page = run('engine.sound', { url: 'https://v3.fal.media/files/a/page' });
		await expect(page).rejects.toThrow('text/html is no sound');
		const guest = run('engine.sound', { url: 'https://v3.fal.media/a' }, actors.traveler);
		await expect(guest).rejects.toThrow('forbidden');
	} finally {
		useNetwork(null);
	}
});

test('a film says what sounds in it, each in a lane, and a sound is named by its hash', async () => {
	const film = (id: string, sound: object) =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: id },
			data: { world: { doc: 'w', at: 'main' }, shots: [shot('a', 5)], sounds: [sound] }
		});
	await film('loud', hum);
	await expect(film('loud-b', { ...hum, sound: 'beep.mp3' })).rejects.toThrow('sounds.0.sound');
	await expect(film('loud-c', { ...hum, lane: 'smell' })).rejects.toThrow('sounds.0.lane');
	await film('loud-d', { ...hum, to: { shot: 'a' } });
	const lost = film('loud-e', { ...hum, to: { shot: 'z' } });
	await expect(lost).rejects.toThrow('hum goes with shot z');
	await expect(film('loud-f', { ...hum, to: { moon: 1 } })).rejects.toThrow('sounds.0.to');
});

test('a sound is louder and quieter as it says', () => {
	const sounds = [{ ...hum, at: 4, volume: 0.5, in: 1, out: 2 }];
	const cues = cuesOf({ shots: [shot('a', 5)], sounds });
	expect(cues).toMatchObject([{ at: 4, seconds: 4, sound: HASH, volume: 0.5 }]);
	const [cue] = cues;
	expect([0, 0.5, 1, 2, 3, 4].map((t) => loudness(cue, t))).toEqual([0, 0.25, 0.5, 0.5, 0.25, 0]);
});

test('a clip stands by itself, or goes with a shot, a line or a moment in the world', () => {
	const line = { id: 'one', at: 0.5, seconds: 1, voice: 'king', text: 'No.' };
	const film = [shot('a', 2), { ...shot('b', 4, 58, 0.5), lines: [line] }, shot('c', 3, 70)];
	const turned = [film[1], film[0], film[2]];
	const at = (shots: Shot[], to?: object) => placeOf({ shots }, { at: 1, to: to as never });
	expect([at(film), at(turned)]).toEqual([1, 1]);
	expect([at(film, { shot: 'b' }), at(turned, { shot: 'b' })]).toEqual([3, 1]);
	expect([at(film, { line: 'one' }), at(turned, { line: 'one' })]).toEqual([3.5, 1.5]);
	// A piece lands at 59: at half speed that is two seconds into the shot, plus one.
	expect([at(film, { world: 59 }), at(turned, { world: 59 })]).toEqual([5, 3]);
	expect(at(film, { world: 65 })).toBeUndefined();
	const sounds = [{ ...hum, to: { world: 65 } }];
	expect(cuesOf({ shots: film, sounds })).toEqual([]);
});

test('light in a lane of its own goes over what the shots set, for as long as it lasts', () => {
	const shots = [shot('a', 4), shot('b', 4)];
	shots[1].keys[0].light = { look: { rim: 1, fill: 2 } };
	const dim = { look: { rim: 3 } };
	const dusk = {
		id: 'dusk',
		title: 'Dusk',
		at: 3,
		seconds: 3,
		light: dim,
		until: { look: { rim: 5 } }
	};
	const lit = (t: number) => momentAt({ shots, lights: [dusk] }, t).light;
	expect(lit(2)).toEqual({});
	expect(lit(3)).toEqual({ 'look.rim': 3 });
	expect(lit(4.5)).toEqual({ 'look.rim': 4, 'look.fill': 2 });
	expect(lit(7)).toEqual({ 'look.rim': 1, 'look.fill': 2 });
});

/** What the player asks of the browser's sound, written down. */
function fake() {
	const played: number[][] = [];
	let stopped = 0;
	const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
	const context = {
		state: 'running',
		currentTime: 100,
		destination: {},
		createGain: () => ({ gain: param, connect: () => {}, disconnect: () => {} }),
		createBufferSource: () => ({
			connect: () => {},
			start: (...how: number[]) => played.push(how),
			stop: () => stopped++
		})
	};
	return { context, played, stops: () => stopped };
}

test('sounds start at their second, go on from the middle, and stop when the film stands', () => {
	const { context, played, stops } = fake();
	const player = new Player(context as never);
	player.has(
		cuesOf({ shots: [shot('a', 9)], sounds: [hum] }),
		new Map([[HASH, {} as AudioBuffer]])
	);
	expect(player.follow(0, true)).toBe(0);
	expect(played).toEqual([[101, 0, 4]]);
	// The clocks differ by a little: nothing is played anew, and the film is not pushed either.
	context.currentTime += 1.02;
	expect(player.follow(1, true)).toBe(0);
	context.currentTime += 1.05;
	expect(player.follow(2, true)).toBeCloseTo(0.07, 5);
	expect(played.length).toBe(1);
	// Somebody goes to another second.
	player.follow(3, true);
	expect(stops()).toBe(1);
	expect(played[1]).toEqual([context.currentTime, 2, 2]);
	player.follow(3, false);
	expect(stops()).toBe(2);
	player.follow(3, false);
	expect(stops()).toBe(2);
	// Before anybody has touched the page a browser plays nothing: the film goes on alone.
	context.state = 'suspended';
	expect(player.follow(4, true)).toBe(0);
	expect(played.length).toBe(2);
});

test('the picture leans towards the sound, too little to be seen, and keeps up with it', () => {
	const { context, played } = fake();
	const player = new Player(context as never);
	expect(stepped(1, 0.01, true, player)).toBeCloseTo(1.01, 9);
	player.has(
		cuesOf({ shots: [shot('a', 9)], sounds: [hum] }),
		new Map([[HASH, {} as AudioBuffer]])
	);
	player.follow(1, true);
	context.currentTime += 0.11;
	expect(stepped(1, 0.01, true, player)).toBeCloseTo(1.012, 9);
	// Pictures that come slowly leave some out: the sound never starts anew for them.
	let second = 1.1;
	for (let i = 0; i < 9; i++) {
		context.currentTime += 0.6;
		second = stepped(second, 0.6, true, player);
	}
	expect(second).toBeCloseTo(6.5, 1);
	expect(played.length).toBe(1);
	// Without sound a film goes on where it was held up.
	player.stop();
	expect(stepped(1, 0.6, true, null)).toBeCloseTo(1.1, 9);
	expect(stepped(1, 0.6, false, player)).toBe(1);
});
