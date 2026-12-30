// Clips: what was filmed or made elsewhere, shown over the world for a while of the film. They
// follow the film's clock, whoever moves it, and never push it.
import { Arriving } from '../src/lib/engine/arriving';
import { expect, test } from 'bun:test';
import { blobHash } from '../api/ops/blob-store';
import { useNetwork } from '../api/services/transport';
import { ClipWatch } from '../src/lib/engine/clip-watch';
import { ahead, clipAt, follow, inClip, mayBeOld, shareOf, turnOf } from '../src/lib/engine/clips';
import { cutBy } from '../src/lib/engine/cut';
import { useLocal } from './helpers/local';

const { run, actors, ctx } = useLocal('engine-clips');
const how = 'Made up for this test';
const HASH = 'b'.repeat(64);
const clip = { id: 'maia', video: HASH, at: 10, seconds: 4, skip: 1, in: 0, out: 0 };

test('a video is taken from where it was made and kept as ours, and nothing else is', async () => {
	const type = (is: string) => async () =>
		new Response('film', { headers: { 'content-type': is } });
	try {
		useNetwork(type('video/mp4'));
		const kept = await run('engine.video_add', { url: 'https://v3b.fal.media/files/b/a.mp4', how });
		expect(kept).toEqual({ video: expect.stringMatching(/^[0-9a-f]{64}$/), size: 4 });
		const elsewhere = run('engine.video_add', { url: 'https://example.org/a.mp4', how });
		await expect(elsewhere).rejects.toThrow('fal.media');
		const guest = run('engine.video_add', { url: 'https://v3.fal.media/a', how }, actors.traveler);
		await expect(guest).rejects.toThrow('forbidden');
		useNetwork(type('image/webp'));
		const face = await run('engine.picture_add', {
			url: 'https://v3b.fal.media/files/b/a.webp',
			how
		});
		expect(face).toEqual({ picture: expect.stringMatching(/^[0-9a-f]{64}$/), size: 4 });
		const drawing = { url: 'https://v3b.fal.media/files/b/a.svg', how };
		useNetwork(type('image/svg+xml'));
		await expect(run('engine.picture_add', drawing)).rejects.toThrow('image/svg+xml is no picture');
		useNetwork(type('audio/mpeg'));
		const sound = run('engine.video_add', { url: 'https://v3.fal.media/files/a/beep.mp3', how });
		await expect(sound).rejects.toThrow('audio/mpeg is no video');
	} finally {
		useNetwork(null);
	}
});

/** A server that gives a file piece by piece, as fal's does. */
function pieces(file: Uint8Array, asked: string[]) {
	return async (_: URL, init: RequestInit) => {
		const range = new Headers(init.headers).get('range') ?? '';
		asked.push(range);
		const [from, to] = range.replace('bytes=', '').split('-').map(Number);
		const part = file.slice(from, to + 1);
		const headers = {
			'content-type': 'video/mp4',
			'content-range': `bytes ${from}-${from + part.length - 1}/${file.length}`
		};
		return new Response(part, { status: 206, headers });
	};
}

test('a large video comes and is kept in pieces, and is read from any place in it', async () => {
	const file = new Uint8Array(20 * 1024 * 1024 + 5).map((_, i) => (i * 31) ^ (i >> 9));
	const asked: string[] = [];
	const add = () => run('engine.video_add', { url: 'https://v3b.fal.media/files/b/long.mp4', how });
	try {
		useNetwork(pieces(file, asked));
		const kept = await add();
		expect(kept).toEqual({ video: blobHash(file), size: file.length });
		// Once to know its hash, once to keep it; one that is known is only read.
		expect(asked).toHaveLength(6);
		expect(await add()).toEqual(kept);
		expect(asked).toHaveLength(9);
		const link = await run('blob.url', { hash: kept.video, seconds: 3600 });
		expect(link.size).toBe(file.length);
		const from = file.length - 10;
		const files = ctx.files as unknown as { serve(req: Request): Promise<Response> };
		const ask = (range?: string) =>
			files.serve(new Request(link.url, { headers: range ? { range } : {} }));
		const end = await ask(`bytes=${from}-`);
		expect([end.status, end.headers.get('content-range')]).toEqual([
			206,
			`bytes ${from}-${file.length - 1}/${file.length}`
		]);
		expect(new Uint8Array(await end.arrayBuffer())).toEqual(file.slice(from));
		expect((await ask('bytes=2-5')).headers.get('content-length')).toBe('4');
		expect((await ask(`bytes=${file.length}-`)).status).toBe(416);
		expect(blobHash(new Uint8Array(await (await ask()).arrayBuffer()))).toBe(kept.video);
	} finally {
		useNetwork(null);
	}
});

test('a video that changes while it is taken is not kept', async () => {
	const file = new Uint8Array(9 * 1024 * 1024);
	const asked: string[] = [];
	try {
		useNetwork(async (url, init) => {
			if (asked.length === 2) file[3] = 1;
			return pieces(file, asked)(url, init);
		});
		const hash = blobHash(file);
		const add = run('engine.video_add', { url: 'https://v3b.fal.media/files/b/odd.mp4', how });
		await expect(add).rejects.toThrow('changed');
		await expect(run('blob.url', { hash })).rejects.toThrow('not_found');
		expect(await ctx.files.get(`blobs/${hash}`)).toBeNull();
	} finally {
		useNetwork(null);
	}
});

test('only an address of our storage that is no longer new is asked for again', () => {
	expect(mayBeOld('https://a/b', 0, 61_000)).toBe(true);
	expect(mayBeOld('https://a/b', 0, 5_000)).toBe(false);
	expect(mayBeOld('blob:https://a/b', 0, 61_000)).toBe(false);
});

test('a film names its clips by their hash', async () => {
	const film = (id: string, clip: object) =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: id },
			data: { world: { doc: 'w', at: 'main' }, shots: [], clips: [clip] }
		});
	const { video, ...rest } = clip;
	await film('clipped', { ...rest, title: 'Maia', video });
	await expect(film('clipped-b', { ...rest, title: 'M', video: 'a.mp4' })).rejects.toThrow(
		'clips.0.video'
	);
});

test('when each is seen is for the programs that cut the film to say', async () => {
	const rows = ['at\t10', 'seconds\t4', 'skip\t1', `video\t${HASH}`];
	const answer = {
		...{ rows: rows.map((r) => `cut\tclips\tmaia\t${r}`).join('\n'), names: [] },
		track: new Float32Array()
	};
	const cut = await cutBy([], [async () => answer]);
	expect(cut.clips).toEqual([clip]);
	expect(clipAt(cut.clips, 9.99)).toBeUndefined();
	expect(clipAt(cut.clips, 10)).toEqual(clip);
	expect(clipAt(cut.clips, 14)).toBeUndefined();
	// Of two at once the one that began last is seen.
	expect(clipAt([clip, { ...clip, id: 'b', at: 12 }], 13)?.id).toBe('b');
	expect(inClip(clip, 12.5)).toBe(3.5);
});

test('it may come and go softly, over whatever the world shows there', () => {
	expect([10, 12, 13.99].map((s) => shareOf(clip, s))).toEqual([1, 1, 1]);
	const soft = { ...clip, in: 1, out: 0.5 };
	expect([10, 10.5, 11, 13.5, 13.75, 14].map((s) => shareOf(soft, s))).toEqual([
		0, 0.5, 1, 1, 0.5, 0
	]);
});

/** A video as a browser has it. */
const video = (now: number, paused: boolean) => ({
	...{ currentTime: now, paused, playbackRate: 1, seeking: false, duration: 5, plays: 0 },
	async play() {
		this.plays++;
		this.paused = false;
	},
	pause() {
		this.paused = true;
	}
});

test('it stands where the film stands, and runs where it runs', () => {
	const v = video(0, false);
	follow(v, 2, false);
	expect([v.paused, v.currentTime]).toEqual([true, 2]);
	follow(v, 2, true);
	expect([v.paused, v.plays]).toEqual([false, 1]);
	// A little off, it runs a little faster or slower instead of jumping.
	v.currentTime = 2.0;
	follow(v, 2.1, true);
	expect(v.currentTime).toBe(2.0);
	expect(v.playbackRate).toBeGreaterThan(1);
	follow(v, 2.0, true);
	expect(v.playbackRate).toBe(1);
	// Far off, somebody went elsewhere in the film.
	follow(v, 4, true);
	expect(v.currentTime).toBe(4);
	// While it still goes there it is not sent again.
	const going = { ...video(1, false), seeking: true };
	follow(going, 4, true);
	expect(going.currentTime).toBe(1);
	// The last picture stays when the film's clip is longer than the video.
	follow(v, 9, false);
	expect(v.currentTime).toBeLessThan(5);
});

test('it runs evenly: its speed is touched seldom, and small slips are never jumps', () => {
	const v = { ...video(0, true), sets: 0, jumps: 0 };
	let [now, rate] = [0, 1];
	Object.defineProperty(v, 'currentTime', {
		get: () => now,
		set(to) {
			v.jumps++;
			now = to;
		}
	});
	Object.defineProperty(v, 'playbackRate', {
		get: () => rate,
		set(to) {
			v.sets++;
			rate = to;
		}
	});
	// Ten seconds of a film whose clock trembles a little; the video begins a good while late.
	v.duration = 20;
	for (let i = 0; i < 600; i++) {
		if (i > 24) now += rate / 60;
		follow(v, i / 60 + (i % 3) * 0.008, true);
	}
	expect(v.jumps).toBe(0);
	expect(v.sets).toBeLessThan(5);
	expect(rate).toBe(1);
	expect(Math.abs(now - 10)).toBeLessThan(0.07);
});

test('what a picture still waits for is said large, over all of it', async () => {
	const page = await Bun.file('src/lib/engine/Viewport.svelte').text();
	expect(page).toContain('<p class="busy" role="status">{said}</p>');
	const look = /\.busy \{([^}]*)\}/.exec(page)?.[1] ?? '';
	for (const part of ['inset: 0', 'place-items: center', 'var(--text-display)', 'var(--ink)'])
		expect(look).toContain(part);
});

test('a video runs already when it comes into view, as far as it has something before that', () => {
	const clip = { id: 'a', video: 'x', at: 10, seconds: 4, skip: 0.8, in: 0, out: 0 };
	expect(ahead(clip)).toBe(0.8);
	expect(ahead({ ...clip, skip: 3 })).toBe(1);
	expect(ahead({ ...clip, skip: 0.2 })).toBe(0.2);
	expect(ahead({ ...clip, skip: 0 })).toBe(0);
	expect([9.1, 9.3, 10, 13.9, 14].map((s) => turnOf(clip, s))).toEqual([
		false,
		true,
		true,
		true,
		false
	]);
	// It goes on without a jump from before its turn into it.
	expect(inClip(clip, 9.5)).toBeCloseTo(0.3);
	expect(clipAt([clip], 9.6)).toBeUndefined();
});

test('before anybody sees it, it catches up fast, so that it is on time and even once it is seen', () => {
	const v = video(1, false);
	follow(v, 1.3, true, false);
	expect(v.playbackRate).toBe(2);
	v.currentTime = 1.5;
	follow(v, 1.505, true, false);
	expect(v.playbackRate).toBe(1);
	// Seen, the same slip is made up for so slowly that nobody notices.
	v.currentTime = 1.4;
	follow(v, 1.5, true, true);
	expect(v.playbackRate).toBeCloseTo(1.05);
});

test('a film stands until the video in view is where the film is, but not for ever', async () => {
	const said: boolean[] = [];
	const arriving = new Arriving((is) => said.push(is), 5);
	arriving.on(false);
	expect(said).toEqual([]);
	// The film began again: its video goes back to its beginning.
	arriving.on(true);
	arriving.on(true);
	expect(said).toEqual([true]);
	arriving.end();
	expect(said).toEqual([true, false]);
	// One that does not get there holds the film up once, and not again on every picture.
	arriving.on(true);
	await new Promise((done) => setTimeout(done, 15));
	arriving.on(true);
	expect(said).toEqual([true, false, true, false]);
	arriving.on(false);
	arriving.on(true);
	expect(said.at(-1)).toBe(true);
	arriving.end();
});

test('a run tells how evenly its clips were seen', () => {
	const watch = new ClipWatch();
	expect(watch.went()).toBeUndefined();
	const v = video(0, false);
	// What comes before it is seen does not count, nor the time between two clips.
	watch.picture(0, false);
	for (const now of [1000, 1042, 1083, 1250]) watch.picture(now, true);
	watch.picture(1300, false);
	watch.picture(9000, true);
	watch.kept(v, true);
	watch.kept({ ...v, playbackRate: 1.05 }, true);
	watch.kept({ ...v, playbackRate: 2 }, false);
	for (const seeking of [true, true, false, true]) watch.kept({ ...v, seeking }, true);
	const gap = { p50: 42, p95: 167, p99: 167, max: 167 };
	expect(watch.went()).toEqual({ pictures: 5, gap, sent: 2, sped: 0.17 });
});
