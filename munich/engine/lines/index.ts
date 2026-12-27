// Every tram, bus, U-Bahn and S-Bahn line that touches the city, as the official timetable has it:
// both ends, the way, the stops and every departure of an ordinary school-day Tuesday. All of it
// comes from munich/assets/lines.bin (munich/bake/lines); nothing about a line is typed in here.
import { unpack, type Arrays } from '../../city/pack';

export type Kind = 'tram' | 'bus' | 'u' | 's';
export type Halt = {
	name: string;
	/** Where the stop's sign stands, as surveyed: a few metres beside the lane or track. */
	x: number;
	z: number;
	/** Metres on the way; -1 where the way does not reach (more than 500 m outside the box). */
	along: number;
	inside: boolean;
	/** Seconds by the timetable from the first stop inside the box to this one. */
	after: number;
};
/** One line in one direction. Frequent short runs are ways of their own. */
export type Way = {
	kind: Kind;
	line: string;
	/** Names of the first and the last stop. */
	from: string;
	to: string;
	/** What the vehicle and the plates at the stops say. */
	sign: string;
	/** Metres; empty where the file has none (S-Bahn, regional buses). */
	way: [number, number][];
	halts: Halt[];
	/** Departures by hour from the first stop inside the box. */
	hourly: number[];
	/** The same as minutes of the day, in order. */
	starts: number[];
};

export type LinesMeta = {
	/** Which timetable each file holds. */
	valid: Record<string, string>;
	names: string[];
	/** Kind, line, index of the sign's name. */
	ways: [Kind, string, number][];
};

/** Metres are kept as decimetres, those of stops outside the box as metres. */
const UNIT = 10;
/** Whole numbers one after the other, small ones in one byte; `step` ones may be negative. */
class Reader {
	private at = 0;
	constructor(private readonly bytes: Uint8Array) {}
	next(): number {
		let [value, scale] = [0, 1];
		for (;;) {
			const byte = this.bytes[this.at++]!;
			value += (byte & 127) * scale;
			if (byte < 128) return value;
			scale *= 128;
		}
	}
	step(): number {
		const n = this.next();
		return n & 1 ? -(n + 1) / 2 : n / 2;
	}
	list<T>(make: (i: number) => T): T[] {
		return Array.from({ length: this.next() }, (_, i) => make(i));
	}
}

type Post = { name: string; x: number; z: number; inside: boolean };
/** Where a stop stands in the street: its post on the pavement, and every line that calls there. */
export type Stand = {
	name: string;
	x: number;
	z: number;
	/** The way the vehicles look: 0 north, clockwise. */
	heading: number;
	/** The pavement lies to the left of the vehicles, as at an island between two tracks. */
	left: boolean;
	/** Middle of its shelter and of its board, if it has them. */
	shelter: [number, number] | null;
	board: [number, number] | null;
	calls: { way: Way; halt: number }[];
};
type File = ArrayBuffer | { meta: unknown; arrays: Arrays };

type Read = { list: Way[]; posts: Post[]; calls: Stand['calls'][] };
/** A file is read once: whoever asks for its lines gets the same ones. */
const known = new WeakMap<Arrays, Read>();
function readWays(meta: LinesMeta, arrays: Arrays): Read {
	let read = known.get(arrays);
	if (!read) known.set(arrays, (read = waysOf(meta, arrays)));
	return read;
}

function waysOf({ names, ways }: LinesMeta, arrays: Arrays): Read {
	const of = (name: string) => new Reader(arrays[name] as Uint8Array);
	const [posted, paved, halted, alongs, afters, started] = [
		...['posts', 'paths', 'halts', 'along', 'after', 'starts'].map(of)
	] as [Reader, Reader, Reader, Reader, Reader, Reader];
	const posts = posted.list((): Post => {
		const word = posted.next();
		const inside = (word & 1) === 1;
		const unit = inside ? UNIT : 1;
		const [x, z] = [posted.step() / unit, posted.step() / unit];
		return { name: names[word >> 1]!, x, z, inside };
	});
	const paths = paved.list(() => {
		let [x, z] = [0, 0];
		return paved.list((): [number, number] => {
			x += paved.step();
			z += paved.step();
			return [x / UNIT, z / UNIT];
		});
	});
	/** By signpost, who calls there. */
	const calls: Stand['calls'][] = posts.map(() => []);
	const list = ways.map(([kind, line, sign]): Way => {
		const path = paths[halted.next()]!;
		let [along, after, minute] = [0, 0, 0];
		const ids = halted.list(() => halted.next());
		const halts = ids.map((id): Halt => {
			const gap = alongs.next();
			if (gap) along += gap - 1;
			after += afters.step();
			return { ...posts[id]!, along: gap ? along / UNIT : -1, after };
		});
		const starts = started.list(() => (minute += started.next()));
		const hourly = new Array<number>(24).fill(0);
		for (const m of starts) hourly[Math.floor(m / 60)]!++;
		const [from, to] = [halts[0]!.name, halts.at(-1)!.name];
		const way = { kind, line, from, to, sign: names[sign]!, way: path, halts, hourly, starts };
		ids.forEach((id, halt) => calls[id]!.push({ way, halt }));
		return way;
	});
	return { list, posts, calls };
}

/** Every line, from the unpacked file (`kit.baked.lines`) or from its plain bytes. */
export function readLines(file: File): Way[] {
	const { meta, arrays } = file instanceof ArrayBuffer ? unpack(file) : file;
	return [...readWays(meta as LinesMeta, arrays).list];
}

/** Every stop of a tram or bus as it stands in the street; the same file. */
export function readStands(file: File): Stand[] {
	const { meta, arrays } = file instanceof ArrayBuffer ? unpack(file) : file;
	const { posts, calls } = readWays(meta as LinesMeta, arrays);
	const r = new Reader(arrays.places as Uint8Array);
	return r.list((): Stand => {
		const ids = r.list(() => r.next());
		const [x, z] = [r.step() / UNIT, r.step() / UNIT];
		const word = r.next();
		const [heading, left] = [((word >> 1) / 256) * 2 * Math.PI, (word & 1) === 1];
		const spot = (): [number, number] | null =>
			r.next() ? [x + r.step() / UNIT, z + r.step() / UNIT] : null;
		const [shelter, board] = [spot(), spot()];
		const all = ids.flatMap((id) => calls[id]!);
		return { name: posts[ids[0]!]!.name, x, z, heading, left, shelter, board, calls: all };
	});
}

/** The U or the S on its post at the top of the stairs of a station. */
export type Letter = { of: 'u' | 's'; x: number; z: number; heading: number };

/** Those of every station whose ways in are not drawn themselves; the same file. */
export function readLetters(file: File): Letter[] {
	const { arrays } = file instanceof ArrayBuffer ? unpack(file) : file;
	if (!arrays.signs) return [];
	const r = new Reader(arrays.signs as Uint8Array);
	return r.list((): Letter => {
		const word = r.next();
		const [x, z] = [r.step() / UNIT, r.step() / UNIT];
		return { of: word & 1 ? 's' : 'u', x, z, heading: ((word >> 1) / 256) * 2 * Math.PI };
	});
}

/** Seconds between two departures in this hour of the day, Infinity when there is none. */
export function headway({ hourly }: Pick<Way, 'hourly'>, hour: number): number {
	const h = Math.floor(((hour % 24) + 24) % 24);
	return hourly[h] ? 3600 / hourly[h] : Infinity;
}
