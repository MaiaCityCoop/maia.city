// The film's container, written here: what a player reads from it is what was put in.
import { expect, test } from 'bun:test';
import { type Sample, start, tail } from '../src/lib/engine/mp4';

type Box = { kind: string; data: DataView };
/** The boxes in a stretch of bytes, one after the other. */
function boxes(bytes: Uint8Array, from = 0): Box[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const all: Box[] = [];
	for (let at = from; at < bytes.length; at += view.getUint32(at)) {
		const size = view.getUint32(at);
		if (size < 8) throw new Error(`A box of ${size} bytes`);
		const kind = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
		all.push({ kind, data: new DataView(bytes.buffer, bytes.byteOffset + at + 8, size - 8) });
	}
	return all;
}
const bytesOf = ({ data }: Box) => new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
function inside(bytes: Uint8Array, ...path: string[]): Box[] {
	const [kind, ...rest] = path;
	const here = boxes(bytes).filter((b) => b.kind === kind);
	return rest.length ? here.flatMap((b) => inside(bytesOf(b), ...rest)) : here;
}
const numbers = ({ data }: Box, from: number, count: number) =>
	Array.from({ length: count }, (_, i) => data.getUint32(from + i * 4));

const sample = (at: number, shown: number, key = false): Sample => ({
	at,
	size: 100 + at,
	shown,
	key
});
const picture = {
	...{ kind: 'avc1' as const, setup: new Uint8Array([1, 2, 3]), size: [3840, 2160] as const },
	color: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } as const
};
const table = ['trak', 'mdia', 'minf', 'stbl'];

test('a file begins with its kind and one long box for all that is recorded', () => {
	const head = start();
	expect(boxes(head.subarray(0, head.length - 16)).map((b) => b.kind)).toEqual(['ftyp']);
	const long = new DataView(head.buffer, head.byteOffset + head.length - 16);
	// 1 says that the real size follows in eight bytes: a film in 4K is larger than four can say.
	expect(long.getUint32(0)).toBe(1);
});

test('every picture is found by its place, its size and its time; key pictures are named', () => {
	const big = 5_000_000_000;
	const pictures = [sample(40, 0, true), sample(300, 1), sample(big, 2, true)];
	const [moov] = boxes(tail({ ...picture, samples: pictures }));
	expect(moov.kind).toBe('moov');
	const all = bytesOf(moov);
	const one = (kind: string) => inside(all, ...table, kind)[0];
	expect(numbers(one('stsz'), 4, 5)).toEqual([0, 3, 140, 400, big + 100 - 2 ** 32]);
	expect(numbers(one('stss'), 4, 3)).toEqual([2, 1, 3]);
	expect(numbers(one('stts'), 4, 3)).toEqual([1, 3, 1]);
	expect([one('co64').data.getBigUint64(8), one('co64').data.getBigUint64(24)]).toEqual([
		40n,
		BigInt(big)
	]);
	expect(one('ctts')).toBeUndefined();
	expect(inside(all, 'trak', 'edts')).toHaveLength(0);
});

test('pictures recorded out of their order are shown in it', () => {
	const pictures = [sample(0, 0, true), sample(1, 2), sample(2, 1), sample(3, 3)];
	const all = bytesOf(boxes(tail({ ...picture, samples: pictures }))[0]);
	// Each is shown so many pictures after its turn, and the film begins where the first one is.
	expect(numbers(inside(all, ...table, 'ctts')[0], 4, 9)).toEqual([4, 1, 1, 1, 2, 1, 0, 1, 1]);
	const [cut] = inside(all, 'trak', 'edts', 'elst');
	expect(cut.data.getInt32(12)).toBe(1);
});

test('sound is a track of its own', () => {
	const sound = { setup: new Uint8Array([0x11, 0x90]), samples: [sample(9, 0), sample(20, 1)] };
	const tracks = tail({ ...picture, samples: [sample(0, 0, true)] }, sound);
	const all = bytesOf(boxes(tracks)[0]);
	expect(inside(all, 'trak')).toHaveLength(2);
	const setups = inside(all, ...table, 'stsd').map((b) =>
		String.fromCharCode(...bytesOf(b).subarray(12, 16))
	);
	expect(setups).toEqual(['avc1', 'mp4a']);
});
