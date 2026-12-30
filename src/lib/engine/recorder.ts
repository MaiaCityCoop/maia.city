// Records pictures and a film's sound as an MP4 (mp4.ts), with the encoders the browser has. It goes
// to the disk piece by piece where there is a way to: a film in 4K is larger than a page may hold.
import { RATE as HERTZ } from './mix';
import { PIECE, type Picture, type Sample, sized, start, tail } from './mp4';
import { type Kept, RATE, SIZES } from './save';
import type { Size } from './pace';
import { inShape, type Shape } from './shape';

const FILE = 'film.mp4';
const SOUND = { codec: 'mp4a.40.2', sampleRate: HERTZ, numberOfChannels: 2, bitrate: 256_000 };
/** What YouTube asks for with 60 pictures a second, and the levels that go so far. */
const FORMS = {
	2160: { bitrate: 68_000_000, avc1: 'avc1.640034', hvc1: 'hvc1.1.6.L153.B0' },
	1080: { bitrate: 16_000_000, avc1: 'avc1.64002a', hvc1: 'hvc1.1.6.L123.B0' }
};
/** Seconds from one picture that stands for itself to the next. */
const KEY = 2;
/** Pictures that wait for the encoder; more would only fill the memory. */
const WAIT = 4;

export type Form = {
	kind: Picture['kind'];
	size: Size;
	config: VideoEncoderConfig;
};

/** The largest film of a shape this browser can record; null if it can record none. */
export async function formOf(shape?: Shape): Promise<Form | null> {
	if (!('VideoEncoder' in globalThis && 'AudioEncoder' in globalThis)) return null;
	// A browser that throws at the question cannot do it either.
	const heard = await AudioEncoder.isConfigSupported(SOUND).catch(() => null);
	if (!heard?.supported) return null;
	for (const wide of SIZES)
		for (const kind of ['avc1', 'hvc1'] as const) {
			const size = inShape(wide, shape);
			const [width, height] = size;
			const { bitrate, [kind]: codec } = FORMS[wide[1]];
			const config: VideoEncoderConfig = {
				...{ codec, width, height, bitrate, framerate: RATE, latencyMode: 'quality' },
				...(kind === 'avc1' ? { avc: { format: 'avc' } } : { hevc: { format: 'hevc' } })
			};
			// As above: no answer is a no.
			const can = await VideoEncoder.isConfigSupported(config).catch(() => null);
			if (can?.supported) return { kind, size, config };
		}
	return null;
}

type Shelf = {
	write(at: number, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
	end(): Promise<Blob>;
	stop(): Promise<void>;
};
/** The page's own place on the disk; in a private window, or an old browser, only the memory. */
async function shelf(): Promise<Shelf> {
	try {
		const folder = await navigator.storage.getDirectory();
		const file = await folder.getFileHandle(FILE, { create: true });
		const into = await file.createWritable();
		return {
			write: (position, data) => into.write({ type: 'write', position, data }),
			async end() {
				await into.close();
				return file.getFile();
			},
			stop: () => into.abort()
		};
	} catch {
		const all = new Map<number, Uint8Array<ArrayBuffer>>();
		return {
			// Told again, the first piece takes the place of what it was.
			write: async (at, bytes) => void all.set(at, bytes),
			end: async () => new Blob([...all.values()]),
			stop: async () => all.clear()
		};
	}
}

type Made = { bytes: Uint8Array<ArrayBuffer>; seconds: number; key: boolean };
const read = (chunk: EncodedVideoChunk | EncodedAudioChunk): Made => {
	const bytes = new Uint8Array(chunk.byteLength);
	chunk.copyTo(bytes);
	return { bytes, seconds: chunk.timestamp / 1e6, key: chunk.type === 'key' };
};
const setupOf = (given: AllowSharedBufferSource): Uint8Array =>
	ArrayBuffer.isView(given)
		? new Uint8Array(given.buffer, given.byteOffset, given.byteLength).slice()
		: new Uint8Array(given).slice();

/** All of the film's sound as AAC. */
async function recordedSound(sound: AudioBuffer) {
	const made: Made[] = [];
	let setup: Uint8Array | undefined;
	let failed: unknown;
	const encoder = new AudioEncoder({
		output(chunk, about) {
			made.push(read(chunk));
			if (about?.decoderConfig?.description) setup ??= setupOf(about.decoderConfig.description);
		},
		error: (e) => (failed = e)
	});
	encoder.configure(SOUND);
	for (let at = 0; at < sound.length; at += HERTZ) {
		const frames = Math.min(HERTZ, sound.length - at);
		const data = new Float32Array(frames * 2);
		for (const side of [0, 1])
			data.set(sound.getChannelData(side).subarray(at, at + frames), side * frames);
		const piece = new AudioData({
			...{ format: 'f32-planar', sampleRate: HERTZ, numberOfChannels: 2, data },
			...{ numberOfFrames: frames, timestamp: Math.round((at / HERTZ) * 1e6) }
		});
		encoder.encode(piece);
		piece.close();
	}
	await encoder.flush().catch((e) => (failed ??= e));
	if (encoder.state !== 'closed') encoder.close();
	if (failed) throw failed;
	// AAC in two channels at this rate is always told the same way.
	return { made, setup: setup ?? new Uint8Array([0x11, 0x90]) };
}

/** Puts what is recorded on the shelf, one piece after the other. */
async function writer() {
	const on = await shelf();
	const head = start();
	let at = head.length;
	let last = on.write(0, head);
	return {
		put({ bytes, key }: Made, shown: number): Sample {
			const sample = { at, size: bytes.length, shown, key };
			last = last.then(() => on.write(sample.at, bytes));
			// Whoever waits for it hears of it.
			last.catch(() => {});
			at += bytes.length;
			return sample;
		},
		idle: () => last,
		async end(rest: Uint8Array<ArrayBuffer>): Promise<Blob> {
			await last;
			await on.write(at, rest);
			head.set(sized(at - head.length), head.length - 8);
			await on.write(0, head);
			return new Blob([await on.end()], { type: 'video/mp4' });
		},
		async stop() {
			// What failed to be written is thrown away with the rest.
			await last.catch(() => {});
			await on.stop();
		}
	};
}

export async function recorder(
	canvas: HTMLCanvasElement,
	{ kind, size, config }: Form,
	sound: AudioBuffer | null
): Promise<Kept> {
	const heard = sound && (await recordedSound(sound));
	const file = await writer();
	const [pictures, sounds]: [Sample[], Sample[]] = [[], []];
	let about: VideoDecoderConfig | undefined;
	let failed: unknown;
	/** The sound up to there, so that picture and sound lie beside each other in the file. */
	const soundTo = (second: number) => {
		while (heard && (sounds.length * PIECE) / HERTZ <= second && heard.made[sounds.length])
			sounds.push(file.put(heard.made[sounds.length], sounds.length));
	};
	const encoder = new VideoEncoder({
		output(chunk, more) {
			about ??= more?.decoderConfig;
			const made = read(chunk);
			soundTo(made.seconds);
			pictures.push(file.put(made, Math.round(made.seconds * RATE)));
		},
		error: (e) => (failed = e)
	});
	encoder.configure(config);
	const right = () => {
		if (failed) throw failed;
	};
	return {
		async add(second) {
			right();
			const n = Math.round(second * RATE);
			const [timestamp, duration] = [Math.round((n / RATE) * 1e6), Math.round(1e6 / RATE)];
			const frame = new VideoFrame(canvas, { timestamp, duration });
			encoder.encode(frame, { keyFrame: n % (KEY * RATE) === 0 });
			frame.close();
			while (encoder.encodeQueueSize > WAIT && !failed)
				await new Promise<void>((done) => {
					encoder.ondequeue = () => done();
					// An encoder that breaks takes nothing from its queue any more.
					setTimeout(done, 1000);
				});
			await file.idle();
		},
		async end() {
			await encoder.flush().catch((e) => (failed ??= e));
			right();
			encoder.close();
			soundTo(Number.POSITIVE_INFINITY);
			if (!about?.description) throw new Error('This browser does not say how to read its video');
			const picture = { kind, size, setup: setupOf(about.description), color: about.colorSpace };
			const track = heard ? { setup: heard.setup, samples: sounds } : undefined;
			return file.end(tail({ ...picture, samples: pictures }, track));
		},
		async stop() {
			if (encoder.state !== 'closed') encoder.close();
			await file.stop();
		}
	};
}
