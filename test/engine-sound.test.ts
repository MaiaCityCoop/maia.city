// The sound of a film: how it comes into our storage, what plays when, and that it stays with the
// picture without ever pushing it.
import { expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { head, mixed, numbers, RATE } from '../src/lib/engine/mix';
import { loudness, Player, reaches, stepped } from '../src/lib/engine/sound';
import { useLocal } from './helpers/local';

const { run, actors } = useLocal('engine-sound');
const how = 'Made up for this test';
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
		const kept = await run('engine.sound', { url: 'https://v3.fal.media/files/a/beep.mp3', how });
		expect(kept).toEqual({ sound: expect.stringMatching(/^[0-9a-f]{64}$/), size: 4 });
		expect((await run('blob.url', { hash: kept.sound })).url).toBeString();
		const elsewhere = run('engine.sound', { url: 'https://example.org/beep.mp3', how });
		await expect(elsewhere).rejects.toThrow('fal.media');
		useNetwork(type('text/html'));
		const page = run('engine.sound', { url: 'https://v3.fal.media/files/a/page', how });
		await expect(page).rejects.toThrow('text/html is no sound');
		const guest = run('engine.sound', { url: 'https://v3.fal.media/a', how }, actors.traveler);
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

test('all of the sound is ready before a film begins, unless its sounds are slow to arrive', () => {
	expect(reaches(170, 300)).toEqual([170]);
	expect(reaches(170, 5_000)).toEqual([10, 45, 170]);
	expect(reaches(30, 5_000)).toEqual([10, 30]);
	expect(reaches(8, 5_000)).toEqual([8]);
});

test('a sound is louder and quieter as it says', () => {
	const soft = { ...cue, volume: 0.5, in: 1, out: 2 };
	expect([0, 0.5, 1, 2, 3, 4].map((t) => loudness(soft, t))).toEqual([0, 0.25, 0.5, 0.5, 0.25, 0]);
});

/** Media elements as a browser has them, on a clock of our own. */
function browser({ allowed = true } = {}) {
	const is = { now: 0, allowed, stuck: false, slow: 0, strict: false };
	const made: ReturnType<typeof element>[] = [];
	function element() {
		let [time, from] = [0, 0];
		let [touched, muted] = [false, false];
		const passed = () => Math.max(is.now - from - is.slow, 0) / 1000;
		return {
			...{ src: '', duration: 100, paused: true, ended: false, seeking: false },
			...{ loads: 0, plays: 0, seeks: 0 },
			get currentTime() {
				return this.paused || is.stuck ? time : time + passed();
			},
			set currentTime(to: number) {
				this.seeks++;
				time = to;
				from = is.now;
			},
			get muted() {
				return muted;
			},
			/** Safari pauses what is heard all at once and was never touched. */
			set muted(to: boolean) {
				if (muted && !to && is.strict && !touched && !this.paused) this.pause();
				muted = to;
			},
			/** It is suddenly elsewhere by so much, without anybody asking. */
			slips(by: number) {
				from -= by * 1000;
			},
			touch() {
				touched = true;
			},
			async play() {
				this.plays++;
				if (!is.allowed) throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
				this.paused = false;
				from = is.now;
			},
			pause() {
				time = this.currentTime;
				this.paused = true;
			},
			load() {
				this.loads++;
			}
		};
	}
	const player = new Player(
		() => {
			made.push(element());
			return made[made.length - 1];
		},
		() => is.now
	);
	let was = -1;
	/** Plays so many seconds from there, a picture every 20 ms; answers where the film is then. */
	const film = async (second: number, seconds: number) => {
		for (let t = 0; t < seconds; t += 0.02) {
			is.now += 20;
			second = was = stepped(second, 0.02, true, player, second !== was);
			await Promise.resolve();
		}
		return second;
	};
	return { is, made, player, film };
}

test('picture and sound begin together, also when the output needs a second', async () => {
	const { is, made, player, film } = browser();
	is.slow = 1_000;
	player.take('a', 60);
	const second = await film(0, 3);
	expect(player.playing).toBe(true);
	expect(second).toBeGreaterThan(1.8);
	expect(Math.abs(made[0].currentTime - second)).toBeLessThan(0.05);
	expect(made[0].seeks).toBe(1);
});

test('the track goes where the film goes, and stands with it', async () => {
	const { made, player, film } = browser();
	player.take('a', 60);
	await film(0, 1);
	expect(player.jumps).toBe(0);
	const second = await film(30, 1);
	expect(Math.abs(made[0].currentTime - second)).toBeLessThan(0.05);
	expect(player.jumps).toBe(1);
	player.follow(second, false);
	expect(made[0].paused).toBe(true);
	// Beyond its end there is nothing, and the film goes on.
	expect(await film(70, 1)).toBeGreaterThan(70.9);
});

test('a longer track takes over while the film plays, and nothing is missed', async () => {
	const { made, player, film } = browser();
	player.take('opening', 25);
	const second = await film(0, 2);
	player.take('whole', 100);
	expect(made[0].paused).toBe(false);
	const later = await film(second, 1);
	expect(made.map((e) => [e.src, e.paused, e.muted])).toEqual([
		['opening', true, true],
		['whole', false, false]
	]);
	expect(Math.abs(made[1].currentTime - later)).toBeLessThan(0.05);
	expect(player.has(90)).toBe(true);
});

test('a browser that lets no untouched track take over: the one that plays goes on', async () => {
	const { is, made, player, film } = browser();
	is.strict = true;
	player.take('opening', 25);
	const second = await film(0, 2);
	player.take('whole', 100);
	const later = await film(second, 3);
	expect(later).toBeGreaterThan(second + 2.9);
	expect([player.playing, player.halted, player.blocked]).toEqual([true, false, false]);
	expect(made.map((e) => [e.src, e.paused, e.muted])).toEqual([
		['opening', false, false],
		['whole', true, true]
	]);
	// The next touch lets it.
	made[1].touch();
	player.touched('silence');
	await film(later, 1);
	expect(made.map((e) => e.paused)).toEqual([true, false]);
});

test('where the opening ends and the rest may not take over, a touch is asked for', async () => {
	const { is, made, player, film } = browser();
	is.strict = true;
	player.take('opening', 4);
	const second = await film(0, 2);
	player.take('whole', 100);
	const later = await film(second, 3);
	expect(player.blocked).toBe(true);
	made[1].touch();
	player.touched('silence');
	await film(later, 1);
	expect([player.playing, player.has(90), made[1].muted]).toEqual([true, true, false]);
});

test('a browser that wants a touch first is told, and the touch brings the sound', async () => {
	const { is, made, player, film } = browser({ allowed: false });
	player.take('a', 60);
	await film(0, 0.5);
	expect(player.blocked).toBe(true);
	expect(made[0].plays).toBe(1);
	is.allowed = true;
	player.touched('silence');
	const second = await film(0.5, 1);
	expect(player.playing).toBe(true);
	expect(Math.abs(made[0].currentTime - second)).toBeLessThan(0.05);
});

test('a track in which no time passes is opened anew by itself until it is heard', async () => {
	const { is, made, player, film } = browser();
	player.take('a', 60);
	const second = await film(0, 1);
	is.stuck = true;
	const later = await film(second, 4);
	expect(player.deaf).toBe(true);
	expect(made[0].loads).toBeGreaterThan(0);
	is.stuck = false;
	const end = await film(later, 3);
	expect([player.deaf, player.playing]).toEqual([false, true]);
	expect(Math.abs(made[0].currentTime - end)).toBeLessThan(0.05);
});

test('what something else pauses is told, so that the film stands too', async () => {
	const { made, player, film } = browser();
	player.take('a', 60);
	const second = await film(0, 1);
	made[0].pause();
	player.follow(second, true);
	expect(player.halted).toBe(true);
});

test('the picture leans towards the sound, too little to be seen, and keeps up with it', () => {
	const sound = { playing: true, begins: false, follow: () => 0.1 };
	expect(stepped(1, 0.01, true, sound)).toBeCloseTo(1.012, 9);
	expect(stepped(1, 2.5, true, sound)).toBeCloseTo(3.502, 9);
	// Without sound a film goes on where it was held up.
	expect(stepped(1, 0.6, true, null)).toBeCloseTo(1.1, 9);
	expect(stepped(1, 0.6, false, null)).toBe(1);
});

test('a sound that is heard is never cut to fit the picture: the picture keeps up with it', async () => {
	const { is, made, player, film } = browser();
	player.take('a', 60);
	let second = await film(0, 1);
	// Every second the browser is late with it, or tells another time than a moment ago.
	for (const off of [-0.4, 0.5, -0.6, 0.3, -0.3]) {
		const [{ seeks }] = made;
		made[0].slips(off);
		const from = second;
		for (let t = 0; t < 2; t += 0.02) {
			is.now += 20;
			const next = stepped(second, 0.02, true, player);
			expect(next).toBeGreaterThanOrEqual(second);
			second = next;
		}
		expect(second).toBeGreaterThan(from + 1);
		expect(made[0].seeks).toBe(seeks);
		expect(Math.abs(made[0].currentTime - second)).toBeLessThan(0.1);
	}
	expect([player.jumps, player.starts, made[0].plays]).toEqual([0, 1, 1]);
	// Far ahead of a picture that was held up, it is not waited for.
	made[0].slips(5);
	is.now += 20;
	expect(stepped(second, 0.02, true, player)).toBeGreaterThan(second + 4.9);
});

test('a film does not stand at its end for a sound that is over', async () => {
	const { player, film } = browser();
	player.take('a', 2);
	const near = await film(0, 1.94);
	expect(near).toBeGreaterThan(1.9);
	expect(await film(near, 0.2)).toBeGreaterThan(2);
});

test('a film is mixed in pieces that fit together, as one file', async () => {
	const starts: number[][] = [];
	const param = { setValueAtTime() {}, linearRampToValueAtTime() {} };
	const open = (frames: number) => ({
		destination: {},
		createGain: () => ({ gain: param, connect() {} }),
		createBufferSource: () => ({ connect() {}, start: (...how: number[]) => starts.push(how) }),
		startRendering: async () => ({ getChannelData: () => new Float32Array(frames).fill(0.5) })
	});
	const long = { ...cue, at: 18, seconds: 4, skip: 1 };
	const lost = { ...cue, sound: 'b'.repeat(64) };
	const sounds = new Map([[HASH, {} as AudioBuffer]]);
	const { file, peak } = await mixed([long, lost], 25, sounds, open as never);
	// The second piece goes on with it where the first one ended.
	expect(starts).toEqual([
		[18, 1, 4],
		[0, 3, 2]
	]);
	expect([file.size, peak]).toEqual([44 + 25 * RATE * 4, 0.5]);
	expect(new TextDecoder().decode(head(8).slice(0, 4))).toBe('RIFF');
	expect([...numbers(Float32Array.of(0.8), Float32Array.of(-0.5)).all]).toEqual([26213, -16383]);
	// What is too loud is rounded off, never cut.
	const [loud, louder] = numbers(Float32Array.of(1.1, 1.3), Float32Array.of(0, 0)).all.filter(
		Boolean
	);
	expect(loud).toBeGreaterThan(28_000);
	expect(louder).toBeGreaterThan(loud);
	expect(louder).toBeLessThan(32_767);
});
