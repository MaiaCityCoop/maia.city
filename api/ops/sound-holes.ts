// A sound may say in its table of times that nothing lies between two pieces of it. A film player
// waits there; a browser that decodes the sound closes the gap, and all after it is heard too early
// (Maia's voice, a second before her lips, 2026-12-30). So a sound with such a hole is not taken.

/** Boxes that hold the way to a track's times, in an MP4. */
const WAY = ['moov', 'trak', 'mdia', 'minf', 'stbl'];
/** Encoders round; a piece may last a little longer than the others. */
const MORE = 2;

/** The seconds that are missing in an MP4 sound's table of times; 0 for any other sound. */
export function holes(bytes: Uint8Array): number {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const name = (at: number) => String.fromCharCode(...bytes.subarray(at + 4, at + 8));
	if (bytes.length < 16 || name(0) !== 'ftyp') return 0;
	let [rate, missing] = [0, 0];
	const walk = (from: number, to: number) => {
		for (let at = from; at + 8 <= to; ) {
			const size = view.getUint32(at);
			const end = at + size;
			// Of another make (64-bit sizes) or cut short: nothing is known about it.
			if (size < 8 || end > to) return;
			const kind = name(at);
			if (WAY.includes(kind)) walk(at + 8, end);
			if (kind === 'mdhd' && size >= 32) rate = view.getUint32(at + (bytes[at + 8] ? 28 : 20));
			if (kind === 'stts' && rate) missing += gap(at + 12, end) / rate;
			at = end;
		}
	};
	/** How much longer than usual its pieces last, the last one aside: a pair is how many, how long. */
	const gap = (table: number, end: number) => {
		const all = Math.min(view.getUint32(table), Math.floor((end - table - 4) / 8));
		const pairs = Array.from({ length: all }, (_, i) => [
			view.getUint32(table + 4 + i * 8),
			view.getUint32(table + 8 + i * 8)
		]);
		const usual = pairs.reduce((most, p) => (p[0] > most[0] ? p : most), [0, 0])[1];
		return pairs.reduce(
			(sum, [n, long]) => sum + (long > usual * MORE ? n * (long - usual) : 0),
			0
		);
	};
	walk(0, bytes.length);
	return missing;
}
