// The sound of a film: how it comes into our storage, what plays when, and that it stays with the
// picture without ever pushing it.
import { expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { loudness, Player, stepped } from '../src/lib/engine/sound';
import { useLocal } from './helpers/local';

const { run, actors } = useLocal('engine-sound');
const HASH = 'a'.repeat(64);
const shot = {
	...{ id: 'a', title: 'a', seconds: 5, from: 0 },
	keys: [{ id: 'a', t: 0, eye: [0, 2, 4], look: [0, 0, 0], fov: 35 }]
};
const hum = { id: 'hum', lane: 'music' as const, sound: HASH, at: 1, seconds: 4, title: 'Hum' };
const cue = { sound: HASH, at: 1, seconds: 4, skip: 0, volume: 1, in: 0, out: 0 };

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
			data: { world: { doc: 'w', at: 'main' }, shots: [shot], sounds: [sound] }
		});
	await film('loud', hum);
	await expect(film('loud-b', { ...hum, sound: 'beep.mp3' })).rejects.toThrow('sounds.0.sound');
	await expect(film('loud-c', { ...hum, lane: 'smell' })).rejects.toThrow('sounds.0.lane');
});

test('a sound is louder and quieter as it says', () => {
	const soft = { ...cue, volume: 0.5, in: 1, out: 2 };
	expect([0, 0.5, 1, 2, 3, 4].map((t) => loudness(soft, t))).toEqual([0, 0.25, 0.5, 0.5, 0.25, 0]);
});

/** What the player asks of the browser's sound, written down. */
function fake() {
	const played: number[][] = [];
	let stopped = 0;
	const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
	const level = { of: -0.25 };
	const context = {
		state: 'running',
		currentTime: 100,
		destination: {},
		createGain: () => ({ gain: param, connect: () => {}, disconnect: () => {} }),
		createAnalyser: () => ({
			fftSize: 0,
			connect: () => {},
			getFloatTimeDomainData: (into: Float32Array) => into.fill(level.of)
		}),
		createBufferSource: () => ({
			connect: () => {},
			start: (...how: number[]) => played.push(how),
			stop: () => stopped++
		})
	};
	return { context, played, level, stops: () => stopped };
}

test('sounds start at their second, go on from the middle, and stop when the film stands', () => {
	const { context, played, stops } = fake();
	const player = new Player(context as never);
	player.has([cue], new Map([[HASH, {} as AudioBuffer]]));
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
	player.has([cue], new Map([[HASH, {} as AudioBuffer]]));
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
	// So does one long stall, as when the page has much to load.
	context.currentTime += 2.5;
	second = stepped(second, 2.5, true, player);
	expect(second).toBeCloseTo(9, 1);
	expect(played.length).toBe(1);
	// Without sound a film goes on where it was held up.
	player.stop();
	expect(stepped(1, 0.6, true, null)).toBeCloseTo(1.1, 9);
	expect(stepped(1, 0.6, false, player)).toBe(1);
});

test('a sound whose clock stands is told as deaf, and not started over and over', () => {
	const { context, played } = fake();
	const player = new Player(context as never);
	player.has([cue], new Map([[HASH, {} as AudioBuffer]]));
	for (let second = 0; second < 3; second += 0.1) player.follow(second, true);
	expect(player.deaf).toBe(true);
	expect(played.length).toBe(1);
	context.currentTime += 0.1;
	player.follow(3, true);
	expect(player.deaf).toBe(false);
});

test('what was really heard is measured', () => {
	const { context } = fake();
	const player = new Player(context as never);
	expect(player.peak).toBe(0);
	player.has([cue], new Map([[HASH, {} as AudioBuffer]]));
	for (let i = 0; i < 40; i++) {
		context.currentTime += 0.02;
		player.follow(1 + i * 0.02, true);
	}
	expect(player.peak).toBe(0.25);
});

test('a sound whose clock runs and that gives nothing at all is told as deaf', () => {
	const { context, level } = fake();
	const player = new Player(context as never);
	const film = (from: number, to: number) => {
		for (let second = from; second < to; second += 0.1) {
			context.currentTime += 0.1;
			player.follow(second, true);
		}
		return player.deaf;
	};
	player.has([cue], new Map([[HASH, {} as AudioBuffer]]));
	level.of = 0;
	// Nothing sounds yet: silence is right.
	expect(film(0, 1)).toBe(false);
	expect(film(1, 4)).toBe(true);
	level.of = 0.001;
	expect(film(4, 4.8)).toBe(false);
	// A sound that comes from nothing or has a short pause is none that is lost.
	player.has([cue], new Map([[HASH, {} as AudioBuffer]]));
	level.of = 0;
	expect(film(1, 2)).toBe(false);
});
