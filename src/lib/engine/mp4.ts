// An MP4 file around what the browser's encoders make (ISO 14496-12, 14496-14 and 14496-15): the
// recorded pieces come first as they are made, and where each of them lies is told at the end.
import { RATE as HERTZ } from './mix';
import { RATE } from './save';

/** One recorded piece: where in the file, how many bytes, and the how manieth it is to be shown. */
export type Sample = { at: number; size: number; shown: number; key: boolean };
export type Picture = {
	kind: 'avc1' | 'hvc1';
	/** What a decoder needs first, as the encoder gave it. */
	setup: Uint8Array;
	size: readonly [number, number];
	color?: VideoColorSpaceInit;
	samples: Sample[];
};
export type Sound = { setup: Uint8Array; samples: Sample[] };
/** Samples of sound in one piece of AAC. */
export const PIECE = 1024;

type Part = Uint8Array | string | number[];
const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
/** Numbers of so many bytes each, the highest byte first. */
const of = (bytes: 1 | 2 | 4 | 8, ...all: number[]) => {
	const view = new DataView(new ArrayBuffer(all.length * bytes));
	all.forEach((n, i) => {
		if (bytes === 1) view.setUint8(i, n);
		else if (bytes === 2) view.setUint16(i * 2, n);
		else if (bytes === 4) view.setUint32(i * 4, n);
		else view.setBigUint64(i * 8, BigInt(n));
	});
	return new Uint8Array(view.buffer);
};
function joined(parts: Part[]): Uint8Array<ArrayBuffer> {
	const all = parts.map((p) =>
		typeof p === 'string' ? ascii(p) : p instanceof Uint8Array ? p : Uint8Array.from(p)
	);
	const whole = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
	let at = 0;
	for (const p of all) {
		whole.set(p, at);
		at += p.length;
	}
	return whole;
}
const box = (kind: string, ...parts: Part[]) => {
	const inside = joined(parts);
	return joined([of(4, inside.length + 8), kind, inside]);
};
/** A box with a version and flags. */
const full = (kind: string, flags: number, ...parts: Part[]) => box(kind, of(4, flags), ...parts);
const none = (bytes: number) => new Uint8Array(bytes);
/** Neither turned nor scaled. */
const PLAIN = of(4, 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** The first bytes: its kind, and the head of the box for all that is recorded. */
export const start = () =>
	joined([box('ftyp', 'isom', of(4, 0x200), 'isomiso2avc1mp41'), of(4, 1), 'mdat', none(8)]);
/** The size that belongs into the last eight of them, once it is known. */
export const sized = (recorded: number) => of(8, recorded + 16);

/** The same number many times is written once with how many. */
function runs(all: number[]): number[] {
	const out: number[] = [];
	for (const n of all) {
		if (out.length && out[out.length - 1] === n) out[out.length - 2]++;
		else out.push(1, n);
	}
	return out;
}
/** How many pieces after its turn each is shown, and how many all of them wait for that. */
function waits(samples: Sample[]) {
	const early = Math.max(0, ...samples.slice(0, 64).map((s, i) => i - s.shown));
	return { early, each: samples.map((s, i) => s.shown - i + early) };
}

type Track = {
	id: number;
	/** How many of its own steps a second has, and how many one piece takes. */
	scale: number;
	step: number;
	handler: 'vide' | 'soun';
	size: readonly [number, number];
	head: Uint8Array;
	entry: Uint8Array;
	samples: Sample[];
};
function trackOf({ id, scale, step, handler, size, head, entry, samples }: Track): Uint8Array {
	const many = samples.length;
	const long = Math.round((many * step * HERTZ) / scale);
	const { early, each } = waits(samples);
	const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
	const later = runs(each);
	const table = box(
		'stbl',
		full('stsd', 0, of(4, 1), entry),
		full('stts', 0, of(4, 1, many, step)),
		...(each.some(Boolean) ? [full('ctts', 0, of(4, later.length / 2, ...later))] : []),
		...(handler === 'vide' ? [full('stss', 0, of(4, keys.length, ...keys))] : []),
		full('stsc', 0, of(4, 1, 1, 1, 1)),
		full('stsz', 0, of(4, 0, many, ...samples.map((s) => s.size))),
		full('co64', 0, of(4, many), of(8, ...samples.map((s) => s.at)))
	);
	const loud = handler === 'soun' ? 0x100 : 0;
	const [w, h] = size;
	return box(
		'trak',
		full(
			'tkhd',
			3,
			of(4, 0, 0, id, 0, long, 0, 0),
			of(2, 0, 0, loud, 0),
			PLAIN,
			of(4, w * 65536, h * 65536)
		),
		// What waits is not part of the film.
		...(early ? [box('edts', full('elst', 0, of(4, 1, long, early * step, 0x10000)))] : []),
		box(
			'mdia',
			full('mdhd', 0, of(4, 0, 0, scale, many * step), of(2, 0x55c4, 0)),
			full('hdlr', 0, of(4, 0), handler, none(13)),
			box('minf', head, box('dinf', full('dref', 0, of(4, 1), full('url ', 1))), table)
		)
	);
}

/** The numbers ISO 23091-2 has for them. */
const COLORS: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 };
COLORS['iec61966-2-1'] = 13;
function pictureEntry({ kind, setup, size, color }: Picture) {
	const known = (name?: string | null) => COLORS[name ?? 'bt709'] ?? 2;
	const colors = of(2, known(color?.primaries), known(color?.transfer), known(color?.matrix));
	const one = [none(6), of(2, 1), none(16), of(2, ...size), of(4, 0x480000, 0x480000, 0)];
	return box(
		kind,
		...[...one, of(2, 1), none(32), of(2, 24, 0xffff)],
		box(kind === 'avc1' ? 'avcC' : 'hvcC', setup),
		box('colr', 'nclx', colors, [color?.fullRange ? 0x80 : 0])
	);
}
/** Two channels of AAC. */
function soundEntry(setup: Uint8Array) {
	const told = (tag: number, ...parts: Part[]) => {
		const inside = joined(parts);
		return joined([[tag, inside.length], inside]);
	};
	const decoder = told(4, [0x40, 0x15, 0, 0, 0], none(8), told(5, setup));
	const es = told(3, of(2, 2), [0], decoder, told(6, [2]));
	const one = [none(6), of(2, 1), none(8), of(2, 2, 16, 0, 0), of(4, HERTZ * 65536)];
	return box('mp4a', ...one, full('esds', 0, es));
}

/** The last bytes: the tracks and where every piece of them lies. */
export function tail(picture: Picture, sound?: Sound): Uint8Array<ArrayBuffer> {
	const tracks = [
		trackOf({
			...{ id: 1, scale: RATE, step: 1, handler: 'vide', size: picture.size },
			...{ samples: picture.samples, entry: pictureEntry(picture) },
			head: full('vmhd', 1, none(8))
		})
	];
	if (sound)
		tracks.push(
			trackOf({
				...{ id: 2, scale: HERTZ, step: PIECE, handler: 'soun', size: [0, 0] },
				...{ samples: sound.samples, entry: soundEntry(sound.setup) },
				head: full('smhd', 0, none(4))
			})
		);
	const long = Math.round((picture.samples.length * HERTZ) / RATE);
	const head = [of(4, 0, 0, HERTZ, long, 0x10000), of(2, 0x100, 0), none(8), PLAIN, none(24)];
	return box('moov', full('mvhd', 0, ...head, of(4, tracks.length + 1)), ...tracks);
}
