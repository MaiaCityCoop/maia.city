// Recording a film with the browser's encoders, which stand here as small doubles: what they make
// has to end up in one file, picture and sound beside each other.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { formOf, recorder } from '../src/lib/engine/recorder';

const real = { ...globalThis } as Record<string, unknown>;
const NAMES = ['VideoEncoder', 'AudioEncoder', 'VideoFrame', 'AudioData'];
let biggest = 2160;
let breaks = false;

type Out = (chunk: unknown, about?: unknown) => void;
const chunk = (type: string, timestamp: number, byte: number) => ({
	...{ type, timestamp, byteLength: 10 },
	copyTo: (into: Uint8Array) => void into.fill(byte)
});
class Given {
	timestamp: number;
	frames: number;
	constructor(
		first: { numberOfFrames?: number; timestamp?: number },
		more?: { timestamp: number }
	) {
		this.timestamp = more?.timestamp ?? first.timestamp ?? 0;
		this.frames = first.numberOfFrames ?? 1;
	}
	close() {}
}
class Encoder extends EventTarget {
	state = 'unconfigured';
	encodeQueueSize = 0;
	constructor(readonly to: { output: Out; error: (e: Error) => void }) {
		super();
	}
	configure() {
		this.state = 'configured';
	}
	async flush() {}
	close() {
		this.state = 'closed';
	}
}
class Pictures extends Encoder {
	static isConfigSupported = async (c: VideoEncoderConfig) => ({
		supported: Math.min(c.width, c.height) <= biggest && c.codec.startsWith('avc1')
	});
	encode(frame: Given, { keyFrame }: { keyFrame: boolean }) {
		if (breaks) return this.to.error(new Error('no more room'));
		const about = { decoderConfig: { codec: 'avc1', description: new Uint8Array([7, 7]) } };
		this.to.output(chunk(keyFrame ? 'key' : 'delta', frame.timestamp, 0xaa), about);
	}
}
class Sounds extends Encoder {
	static isConfigSupported = async () => ({ supported: true });
	#rest = 0;
	encode(data: Given) {
		this.#rest += data.frames;
		for (; this.#rest >= 1024; this.#rest -= 1024) this.to.output(chunk('key', 0, 0xbb));
	}
}
beforeAll(() => {
	const doubles = {
		VideoEncoder: Pictures,
		AudioEncoder: Sounds,
		VideoFrame: Given,
		AudioData: Given
	};
	Object.assign(globalThis, doubles);
});
afterAll(() => {
	for (const name of NAMES) Object.assign(globalThis, { [name]: real[name] });
});
const canvas = {} as HTMLCanvasElement;
const sound = { length: 48_000, getChannelData: () => new Float32Array(48_000) };

test('4K where the device can record it, else full HD, else nothing', async () => {
	expect((await formOf())?.size).toEqual([3840, 2160]);
	biggest = 1080;
	expect((await formOf())?.size).toEqual([1920, 1080]);
	const upright = await formOf('9:16');
	expect(upright?.size).toEqual([1080, 1920]);
	expect(upright?.config).toMatchObject({ width: 1080, height: 1920 });
	biggest = 0;
	expect(await formOf()).toBeNull();
	biggest = 2160;
});

test('the file holds every picture and the sound that belongs beside it', async () => {
	const form = await formOf();
	if (!form) throw new Error('nothing to record with');
	const film = await recorder(canvas, form, sound as unknown as AudioBuffer);
	for (let n = 0; n < 30; n++) await film.add(n / 60);
	const file = new Uint8Array(await (await film.end()).arrayBuffer());
	const text = Buffer.from(file).toString('latin1');
	for (const kind of ['ftyp', 'mdat', 'moov', 'avc1', 'mp4a']) expect(text).toContain(kind);
	const head = text.indexOf('mdat') + 12;
	const recorded = [...file.subarray(head, text.indexOf('moov') - 4)];
	const [pictures, sounds] = [0xaa, 0xbb].map((b) => recorded.filter((v) => v === b).length / 10);
	expect([pictures, sounds]).toEqual([30, 46]);
	// The size of all that is recorded, told at its beginning.
	const said = new DataView(file.buffer).getBigUint64(head - 8);
	expect(said).toBe(BigInt(recorded.length + 16));
	// The first sound lies beside the first picture, not after all of them.
	expect(recorded.indexOf(0xbb)).toBeLessThan(20);
});

test('an encoder that breaks ends the recording with its own words', async () => {
	const form = await formOf();
	if (!form) throw new Error('nothing to record with');
	const film = await recorder(canvas, form, null);
	breaks = true;
	await film.add(0);
	await expect(film.add(1 / 60)).rejects.toThrow('no more room');
	breaks = false;
	await film.stop();
});
