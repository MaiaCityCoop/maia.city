// A sound whose table of times leaves a hole is heard too early after it: it is not taken.
import { expect, test } from 'bun:test';
import { holes } from '../api/ops/sound-holes';

const u32 = (...n: number[]) =>
	n.flatMap((x) => [x >>> 24, (x >> 16) & 255, (x >> 8) & 255, x & 255]);
const box = (name: string, ...inside: number[][]) => {
	const all = inside.flat();
	return [...u32(all.length + 8), ...[...name].map((c) => c.charCodeAt(0)), ...all];
};
/** An MP4 with these pairs (how many pieces, how long each) at 48,000 a second. */
const sound = (...pairs: [number, number][]) =>
	new Uint8Array([
		...box('ftyp', u32(0, 0)),
		...box(
			'moov',
			box(
				'trak',
				box(
					'mdia',
					box('mdhd', u32(0, 0, 0, 48_000, 0, 0)),
					box('minf', box('stbl', box('stts', u32(0, pairs.length, ...pairs.flat()))))
				)
			)
		)
	]);

test('a sound without a hole is fine, also with a shorter last piece', () => {
	expect(holes(sound([400, 1024], [1, 512]))).toBe(0);
	expect(holes(new TextEncoder().encode('RIFF and so on, no MP4 at all'))).toBe(0);
	expect(holes(new Uint8Array())).toBe(0);
});

test("a second that is left out near the start is found, as in Maia's voice", () => {
	expect(holes(sound([1, 1024], [1, 1024 + 46_416], [357, 1024]))).toBeCloseTo(0.967, 3);
});

test('a table that lies about its length does no harm', () => {
	const bad = sound([400, 1024]);
	new DataView(bad.buffer).setUint32(bad.length - 12, 4_000_000_000);
	expect(holes(bad)).toBe(0);
});
