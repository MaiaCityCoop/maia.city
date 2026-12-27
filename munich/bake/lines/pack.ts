// Writes the chosen lines and their stops as small whole numbers, one kind of number after the
// other, which packs best. The counterpart of the reader in engine/lines.
import { type Arrays, pack } from '../../city/pack';
import type { Pt } from '../../city/geo';
import type { LinesMeta } from '../../engine/lines';
import { alongs } from './along';
import type { Pattern } from './feed';
import type { Sign, Stand } from './stands';
import type { Letter } from './stations';

class Writer {
	private readonly bytes: number[] = [];
	next(n: number): void {
		if (n < 0 || !Number.isInteger(n)) throw new Error(`${n} cannot be written`);
		for (; n > 127; n = Math.floor(n / 128)) this.bytes.push((n % 128) + 128);
		this.bytes.push(n);
	}
	step(n: number): void {
		this.next(n < 0 ? -2 * n - 1 : 2 * n);
	}
	list<T>(items: readonly T[], put: (item: T, i: number) => void): void {
		this.next(items.length);
		items.forEach(put);
	}
	done = () => new Uint8Array(this.bytes);
}

/** Everything once, in the order it is met. */
class Once<T> {
	readonly list: T[] = [];
	private readonly ids = new Map<string, number>();
	of(item: T): number {
		const key = JSON.stringify(item);
		if (!this.ids.has(key)) this.ids.set(key, this.list.push(item) - 1);
		return this.ids.get(key)!;
	}
}

const tenth = (metres: number) => Math.round(metres * 10);

function wayAt(path: Pt[], along: number): { at: Pt; dir: Pt } {
	let run = 0;
	for (let i = 1; ; i++) {
		const [a, b] = [path[i - 1]!, path[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		if (long > 1 && (run + long >= along || i === path.length - 1)) {
			const dir: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
			const t = Math.min(along - run, long);
			return { at: [a[0] + dir[0] * t, a[1] + dir[1] * t], dir };
		}
		run += long;
		if (i === path.length - 1) return { at: b, dir: [1, 0] };
	}
}

type Post = [name: string, x: number, z: number, inside: number];

export class Book {
	private readonly names = new Once<string>();
	private readonly posts = new Once<Post>();
	private readonly paths = new Once<Pt[]>();
	private readonly halts = new Writer();
	private readonly along = new Writer();
	private readonly after = new Writer();
	private readonly starts = new Writer();
	private readonly ways: LinesMeta['ways'] = [];
	/** The signposts in the street, by their number among the posts. */
	readonly signs = new Map<number, Sign & { served: Set<string> }>();

	add(p: Pattern): void {
		this.ways.push([p.kind, p.line, this.names.of(p.sign)]);
		this.halts.next(this.paths.of(p.path.map(([x, z]) => [tenth(x), tenth(z)])));
		const street = p.kind === 'tram' || p.kind === 'bus';
		const along = alongs(p.path, p.calls, street);
		let [run, time, minute] = [0, 0, 0];
		this.halts.list(p.calls, (c, i) => {
			this.names.of(c.name);
			// Outside the box a metre is near enough.
			const at = (v: number) => Math.round(v * (c.inside ? 10 : 1));
			const id = this.posts.of([c.name, at(c.x), at(c.z), c.inside ? 1 : 0]);
			this.halts.next(id);
			this.along.next(along[i]! < 0 ? 0 : 1 + tenth(along[i]!) - run);
			if (along[i]! >= 0) run = tenth(along[i]!);
			this.after.step(p.after[i]! - time);
			time = p.after[i]!;
			if (c.inside && street) this.sign(id, p, along[i]!, i);
		});
		this.starts.list(p.starts, (m) => {
			this.starts.next(m - minute);
			minute = m;
		});
	}

	private sign(id: number, p: Pattern, along: number, i: number): void {
		const { name, x, z } = p.calls[i]!;
		const old = this.signs.get(id);
		const s = old ?? { name, x, z, lane: null, runs: 0, lines: 0, served: new Set<string>() };
		this.signs.set(id, s);
		if (along >= 0) s.lane ??= wayAt(p.path, along);
		s.runs += p.starts.length;
		s.served.add(p.line);
		s.lines = s.served.size;
	}

	pack(
		stands: Stand[],
		numbers: number[],
		letters: Letter[],
		valid: Record<string, string>
	): Uint8Array {
		const signs = new Writer();
		signs.list(letters, ({ of, at, heading }) => {
			signs.next((Math.round((heading / (2 * Math.PI)) * 256) % 256) * 2 + (of === 's' ? 1 : 0));
			signs.step(tenth(at[0]));
			signs.step(tenth(at[1]));
		});
		const [posts, paths, places] = [new Writer(), new Writer(), new Writer()];
		posts.list(this.posts.list, ([name, x, z, inside]) => {
			posts.next(this.names.of(name) * 2 + inside);
			posts.step(x);
			posts.step(z);
		});
		paths.list(this.paths.list, (path) => {
			let [x, z] = [0, 0];
			paths.list(path, (p) => {
				paths.step(p[0] - x);
				paths.step(p[1] - z);
				[x, z] = p;
			});
		});
		places.list(stands, (s) => {
			places.list(s.signs, (i) => places.next(numbers[i]!));
			places.step(tenth(s.x));
			places.step(tenth(s.z));
			const heading = Math.round((s.heading / (2 * Math.PI) + 1) * 256) % 256;
			places.next(heading * 2 + (s.left ? 1 : 0));
			for (const at of [s.shelter, s.board]) {
				places.next(at ? 1 : 0);
				if (at) {
					places.step(tenth(at[0] - s.x));
					places.step(tenth(at[1] - s.z));
				}
			}
		});
		const { halts, along, after, starts } = this;
		const streams = { posts, paths, halts, along, after, starts, places, signs };
		const arrays = Object.fromEntries(
			Object.entries(streams).map(([name, w]) => [name, w.done()])
		) as Arrays;
		const meta: LinesMeta = { valid, names: this.names.list, ways: this.ways };
		return pack(arrays, meta);
	}
}
