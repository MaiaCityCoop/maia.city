// Finds things by what people type: badly, half, in German or English, in any order. Everything is
// looked up in tables that are made once, so twenty thousand things answer between two key strokes.
import type { Season } from '../film/types';
import type { Cost } from '../plugs/slot';
import type { State, Thing } from './catalogue';
import { covers, DICTIONARY, fold, isHow, same, says, slips, split, stem, stems } from './words';

/** What somebody wants: words, and whatever they chose from the lists beside them. */
export type Ask = {
	text?: string;
	family?: string;
	by?: string;
	state?: State;
	season?: Season;
	licence?: string;
	/** Any part of a place's name. */
	place?: string;
	/** The dearest it may be. What nobody measured is left out then. */
	most?: Partial<Cost>;
	sort?: 'best' | 'name' | 'newest' | 'often' | 'cost';
	limit?: number;
};
/** `lacks` are the typed words that nothing written about it has: for 'red tram' it may be blue. */
export type Hit = { thing: Thing; score: number; lacks?: string[] };
/** What became of a typed word: `as` when it was read as another one, `none` when nothing has it. */
export type Heard = { typed: string; as?: string; none?: true };
export type Answer = { hits: Hit[]; total: number; heard: Heard[] };

/** Where a word stands says how much it means. */
const WEIGHT = { name: 10, tag: 6, family: 11, place: 4, more: 3, says: 1.5 } as const;

/** Every way to read one typed word: the words of the index it may mean, and how surely. */
type Reading = { ways: Map<string, number>; as?: string };

/** 'state:broken', 'by:maia', 'triangles<10000': the lists again, for whoever would rather type. */
const FIELDS: Record<string, keyof Ask> = {
	family: 'family',
	familie: 'family',
	by: 'by',
	maker: 'by',
	von: 'by',
	state: 'state',
	zustand: 'state',
	season: 'season',
	licence: 'licence',
	license: 'licence',
	lizenz: 'licence',
	place: 'place',
	ort: 'place',
	sort: 'sort'
};
const COSTS = ['calls', 'triangles', 'mb'] as const;

export function readAsk(ask: string | Ask): Ask {
	const out: Ask = typeof ask === 'string' ? { text: ask } : { ...ask };
	const rest: string[] = [];
	for (const word of (out.text ?? '').split(/\s+/)) {
		const [, field = '', value = ''] = word.match(/^(\p{L}+):(.+)$/u) ?? [];
		const [, cost = '', most = ''] = word.match(/^(\p{L}+)<=?([\d.]+)$/u) ?? [];
		if (Object.hasOwn(FIELDS, field.toLowerCase()))
			Object.assign(out, { [FIELDS[field.toLowerCase()]!]: value.replaceAll('_', ' ') });
		else if (COSTS.some((c) => c === cost) && Number.isFinite(Number(most)))
			out.most = { ...out.most, [cost]: Number(most) };
		else rest.push(word);
	}
	out.text = rest.join(' ').trim();
	return out;
}

const holds = (text: string, part: string) => fold(text).includes(fold(part));

function fits(thing: Thing, ask: Ask): boolean {
	const { family, by, state, season, licence, place, most } = ask;
	if (family && fold(thing.family) !== fold(family)) return false;
	if (by && !holds(thing.by, by)) return false;
	if (state && thing.state !== state) return false;
	if (season && !thing.seasons.includes(season)) return false;
	if (licence && !holds(thing.licence, licence)) return false;
	if (place && !thing.places.some((p) => holds(p.name, place))) return false;
	if (!most) return true;
	const { cost } = thing;
	return !!cost && COSTS.every((c) => cost[c] <= (most[c] ?? Number.POSITIVE_INFINITY));
}

const ORDER: Record<string, (a: Hit, b: Hit) => number> = {
	name: (a, b) => a.thing.name.localeCompare(b.thing.name),
	newest: (a, b) => b.thing.at.localeCompare(a.thing.at),
	often: (a, b) => (b.thing.often ?? -1) - (a.thing.often ?? -1),
	cost: (a, b) => (a.thing.cost?.triangles ?? Infinity) - (b.thing.cost?.triangles ?? Infinity)
};

export class Shelf {
	/** For each word the things that have it, and how much it means there: thing, weight, thing ... */
	private readonly table = new Map<string, number[]>();
	private readonly vocabulary: string[];
	private readonly known: ReadonlySet<string>;
	private readonly read = new Map<string, Reading>();
	private readonly places: ReadonlyMap<Thing, number>;
	/** Lines of a shader share their words with the things they paint, and few people mean them. */
	private readonly worth: Float64Array;
	private readonly score: Float64Array;
	private readonly best: Float64Array;

	constructor(readonly things: readonly Thing[]) {
		const own = new Map<string, number>();
		// Versions of one thing share most of their words, so a text is taken apart only once.
		const texts = new Map<string, string[]>();
		const apart = (text: string) => {
			const words = texts.get(text) ?? [...new Set(stems(text))];
			texts.set(text, words);
			return words;
		};
		things.forEach((thing, i) => {
			own.clear();
			const put = (text: string, weight: number) => {
				for (const word of apart(text)) own.set(word, Math.max(own.get(word) ?? 0, weight));
			};
			put(thing.says, WEIGHT.says);
			put(thing.broke ?? '', WEIGHT.says);
			put(`${thing.state} ${thing.by} ${thing.seasons.join(' ')}`, WEIGHT.more);
			for (const part of thing.id.split(/[.@]/)) put(part, WEIGHT.more);
			for (const place of thing.places) put(place.name, WEIGHT.place);
			put(thing.family, WEIGHT.family);
			put(thing.tags.join(' '), WEIGHT.tag);
			put(thing.name, WEIGHT.name);
			for (const [word, weight] of own) {
				const list = this.table.get(word);
				if (list) list.push(i, weight);
				else this.table.set(word, [i, weight]);
			}
		});
		this.known = new Set([...this.table.keys(), ...DICTIONARY]);
		this.vocabulary = [...this.known];
		this.places = new Map(things.map((thing, i) => [thing, i]));
		this.worth = Float64Array.from(things, (t) => (t.family === 'shaders' ? 0.6 : 1));
		this.score = new Float64Array(things.length);
		this.best = new Float64Array(things.length);
	}

	/** The words of the index a typed word may mean. Slips are only forgiven where nothing fits. */
	private reading(typed: string): Reading {
		const done = this.read.get(typed);
		if (done) return done;
		const ways = new Map<string, number>();
		const add = (word: string, sure: number) => {
			if (this.table.has(word) && sure > (ways.get(word) ?? 0)) ways.set(word, sure);
		};
		const meant = (word: string, sure: number) => {
			add(word, sure);
			for (const other of same(word)) add(other, sure * 0.9);
			for (const inner of covers(word)) add(inner, sure * 0.6);
		};
		const word = stem(typed);
		meant(word, 1);
		const out: Reading = { ways };
		const sure = ways.size > 0;
		for (const other of this.vocabulary) {
			if (other.startsWith(typed) && other !== word)
				(typed.length > 1 ? meant : add)(other, sure ? 0.45 : 0.75);
			else if (typed.length > 3 && other.includes(typed)) add(other, sure ? 0.3 : 0.5);
		}
		if (!ways.size && word.length > 3)
			out.as =
				this.forgive(word, 1, meant) ??
				this.parts(typed, meant) ??
				(word.length > 7 ? this.forgive(word, 2, meant) : undefined);
		if (this.read.size > 500) this.read.clear();
		this.read.set(typed, out);
		return out;
	}

	/** German writes two words as one: 'kleinhesselohersee', 'biergartenkastanie'. The last means most. */
	private parts(typed: string, meant: (word: string, sure: number) => void): string | undefined {
		for (let cut = typed.length - 3; cut > 3; cut--) {
			const [head, tail] = [stem(typed.slice(0, cut)), stem(typed.slice(cut))];
			if (!this.known.has(tail)) continue;
			const first = this.known.has(head)
				? head
				: head.length > 6 && this.forgive(head, 2, () => {});
			if (!first) continue;
			meant(tail, 0.6);
			meant(first, 0.7);
			return `${first} ${tail}`;
		}
	}

	private forgive(
		word: string,
		most: number,
		meant: (word: string, sure: number) => void
	): string | undefined {
		const near: string[] = [];
		for (const other of this.vocabulary) {
			// People seldom slip on the first letter; two slips there would make any word any other.
			if (most > 1 && other[0] !== word[0]) continue;
			const n = slips(word, other, most);
			if (n > most) continue;
			near.push(other);
		}
		// Swapped or wrong letters are likelier than lost ones: 'lidnen' is a Linde and no lid.
		const off = (other: string) => Math.abs(other.length - word.length);
		near.sort((a, b) => off(a) - off(b));
		for (const other of near)
			meant(other, (most > 1 ? 0.4 : 0.6) * (off(other) > off(near[0]!) ? 0.4 : 1));
		return near[0];
	}

	find(wanted: string | Ask): Answer {
		const ask = readAsk(wanted);
		const typed = ask.text ? says(split(ask.text)) : [];
		const { things, score, best } = this;
		const heard: Heard[] = [];
		score.fill(0);
		const touched: number[] = [];
		const words = this.pairs(typed);
		const plainly = words.every((word) => isHow(stem(word)));
		const has: Set<number>[] = [];
		for (const word of words) {
			const { ways, as } = this.reading(word);
			heard.push({ typed: word, ...(as && { as }), ...(!ways.size && { none: true as const }) });
			const from = touched.length;
			let found = 0;
			for (const [other, sure] of ways) {
				const list = this.table.get(other)!;
				for (let k = 0; k < list.length; k += 2) {
					const i = list[k]!;
					if (!best[i]) found++;
					best[i] = Math.max(best[i]!, list[k + 1]! * sure);
					touched.push(i);
				}
			}
			// A word that half the shelf has says little, and one that few have says much.
			const rare = Math.log2(1 + things.length / (found || 1));
			const means = !plainly && isHow(stem(word)) ? 0.5 : 1;
			has.push(new Set(touched.slice(from)));
			for (let t = from; t < touched.length; t++) {
				const i = touched[t]!;
				score[i]! += best[i]! * rare * means * this.worth[i]!;
				best[i] = 0;
			}
		}
		const answer = this.ranked(ask, typed.length ? [...new Set(touched)] : null, heard);
		if (words.length < 2) return answer;
		const hits = answer.hits.map((hit) => {
			const lacks = words.filter((_, w) => !has[w]!.has(this.places.get(hit.thing)!));
			return lacks.length ? { ...hit, lacks } : hit;
		});
		return { ...answer, hits };
	}

	/** Two typed words that are one word to the dictionary or the shelf: 'beer garden', 'tram stop'. */
	private pairs(typed: string[]): string[] {
		const out: string[] = [];
		for (let i = 0; i < typed.length; i++) {
			const pair = i + 1 < typed.length ? typed[i]! + typed[i + 1]! : '';
			if (pair && (this.table.has(stem(pair)) || same(stem(pair)).size)) {
				out.push(pair);
				i++;
			} else out.push(typed[i]!);
		}
		return out;
	}

	private ranked(ask: Ask, found: number[] | null, heard: Heard[]): Answer {
		const { things, score } = this;
		const all: Hit[] = [];
		let top = 0;
		if (found) for (const i of found) top = Math.max(top, score[i]!);
		const take = (i: number) => {
			const thing = things[i]!;
			// What shares only a common word with the wish is no answer to it.
			if (found && score[i]! < top * 0.25) return;
			if (fits(thing, ask)) all.push({ thing, score: score[i]! });
		};
		if (found) found.forEach(take);
		else for (let i = 0; i < things.length; i++) take(i);
		const order = ORDER[ask.sort ?? 'best'];
		const place = (a: Hit, b: Hit) => b.score - a.score || standing(a.thing) - standing(b.thing);
		if (order || found) all.sort((a, b) => order?.(a, b) || place(a, b));
		return { hits: all.slice(0, ask.limit ?? 200), total: all.length, heard };
	}
}

const STANDING: readonly State[] = ['runs', 'kept', 'waiting', 'broken'];
/** Of equals the thing itself comes first, then its versions, and what runs before what waits. */
const standing = (thing: Thing): number => STANDING.indexOf(thing.state) + (thing.plug ? 9 : 0);

/** How many things each word of a list would leave: 'trees 24, broken 5'. */
export function counts(things: readonly Thing[], of: (thing: Thing) => string | readonly string[]) {
	const out = new Map<string, number>();
	for (const thing of things)
		for (const word of [of(thing)].flat()) if (word) out.set(word, (out.get(word) ?? 0) + 1);
	return [...out].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
