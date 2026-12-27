// Two versions beside each other, as numbers and in words. Joining two into a third, where nothing
// is decided in silence. And choosing one: for a shot, a place, a season or the whole city.
import { toLonLat } from '../city/geo';
import type { Season } from '../film/types';
import { type Choices, stands } from '../plugs/choice';
import type { Cost } from '../plugs/slot';
import type { Thing } from './catalogue';
import { change, plain, rgbOf, shift, short } from './words';

/** One number, word or drawing that differs. `path` leads to it: 'model.tall', 'joints.1'. */
export type Change = { path: string; was: unknown; is: unknown; words: string };
type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v);
/** A row of single values is told value by value. A list of lists is a drawing, told as one. */
const isRow = (v: unknown): v is unknown[] =>
	Array.isArray(v) && v.every((x) => typeof x !== 'object');
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const ORDER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
/** 'joints.1' as 'joints, second', 'barkColour' as 'bark colour'. */
export const say = (path: string): string =>
	path
		.split('.')
		.map((part) =>
			/^\d+$/.test(part) ? (ORDER[+part] ?? `number ${+part + 1}`) : plain(part).toLowerCase()
		)
		.join(', ');

const told = (v: unknown): string =>
	typeof v === 'number'
		? short(v)
		: typeof v === 'string'
			? v
			: v === undefined
				? 'nothing'
				: 'a drawing';
function inWords(path: string, was: unknown, is: unknown): string {
	const [a, b] = [typeof was === 'string' && rgbOf(was), typeof is === 'string' && rgbOf(is)];
	const head = `${say(path) || 'all of it'}: `;
	if (a && b) return `${head}${shift(a, b)} (${was} → ${is})`;
	if (typeof was === 'number' && typeof is === 'number')
		return `${head}${short(was)} → ${short(is)}, ${change(was, is)}`;
	if (typeof was === 'object' && typeof is === 'object') return `${head}drawn anew`;
	return `${head}${told(was)} → ${told(is)}`;
}

/** Everything in which two things differ, number by number. */
export function changes(was: unknown, is: unknown, path = ''): Change[] {
	if (same(was, is)) return [];
	const under = (key: string) => (path ? `${path}.${key}` : key);
	if (isFields(was) && isFields(is)) {
		const keys = [...new Set([...Object.keys(was), ...Object.keys(is)])];
		return keys.flatMap((key) => changes(was[key], is[key], under(key)));
	}
	if (isRow(was) && isRow(is) && was.length === is.length)
		return was.flatMap((v, i) => changes(v, is[i], under(String(i))));
	return [{ path, was, is, words: inWords(path, was, is) }];
}

const at = (thing: unknown, path: string): unknown =>
	path
		? path.split('.').reduce<unknown>((v, key) => (v as Fields | undefined)?.[key], thing)
		: thing;
function put(thing: unknown, path: string, value: unknown): unknown {
	const [key, ...rest] = path.split('.') as [string, ...string[]];
	if (!path) return value;
	const copy = (Array.isArray(thing) ? [...thing] : { ...(thing as Fields) }) as Fields;
	copy[key] = put(copy[key], rest.join('.'), value);
	return copy;
}

/** Both changed the same number, and not to the same. */
export type Clash = { path: string; start: unknown; a: unknown; b: unknown; words: string };
export type Joined = {
	/** Null as long as a clash is open: nobody gets a thing that was decided in silence. */
	thing: unknown;
	clashes: Clash[];
	/** What came from only one of the two. */
	fromA: Change[];
	fromB: Change[];
};
/** How a person settled a clash: whose number stands, or a new one. */
export type Settled = Readonly<Record<string, 'a' | 'b' | 'start' | { value: unknown }>>;

/** Whether one path is the other or lies inside it. */
const touches = (a: string, b: string) =>
	a === b || !a || !b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);

/**
 * Joins two versions made from the same start. What one of them left alone, the other may change.
 * Whether the result keeps the slot's promise, `fit` in plugs/slot.ts says: two sound halves can
 * make a wrong whole, such as a lowest height above the highest one.
 */
export function join(start: unknown, a: unknown, b: unknown, settled: Settled = {}): Joined {
	const [inA, inB] = [changes(start, a), changes(start, b)];
	const clashes: Clash[] = [];
	const [fromA, fromB]: [Change[], Change[]] = [[], []];
	let thing = start;
	const decide = (path: string) => {
		const [was, isA, isB] = [at(start, path), at(a, path), at(b, path)];
		const how = Object.hasOwn(settled, path) ? settled[path] : undefined;
		if (how === undefined) {
			const words = `${say(path) || 'all of it'} was ${told(was)}; one made it ${told(isA)}, the other ${told(isB)}`;
			clashes.push({ path, start: was, a: isA, b: isB, words });
		} else {
			const value = typeof how === 'object' ? how.value : { a: isA, b: isB, start: was }[how];
			thing = put(thing, path, value);
		}
	};
	const done = new Set<string>();
	for (const one of inA) {
		const other = inB.filter((c) => touches(c.path, one.path));
		if (
			!other.length ||
			(other.length === 1 && same(other[0]!.is, one.is) && other[0]!.path === one.path)
		) {
			if (!other.length) fromA.push(one);
			thing = put(thing, one.path, one.is);
			continue;
		}
		// The wider of the two paths is the one a person can decide about.
		const path = [one, ...other].reduce((x, y) => (y.path.length < x.path.length ? y : x)).path;
		if (!done.has(path)) decide(path);
		done.add(path);
	}
	for (const one of inB)
		if (!inA.some((c) => touches(c.path, one.path))) {
			fromB.push(one);
			thing = put(thing, one.path, one.is);
		}
	return { thing: clashes.length ? null : thing, clashes, fromA, fromB };
}

/** From free to strict: what is made of two things is as strict as the stricter one. */
const STRICT = ['CC0-1.0', 'CC-BY-4.0', 'ODbL-1.0'];
/**
 * Two joined versions as a draft for plugs/keep.ts, which gives it a name and holds it against the
 * slot's promise. It names both it was made from. Where one has no licence, the draft has none.
 */
export function draftOf(a: Thing, b: Thing, thing: unknown, by: string) {
	const [x, y] = [a, b].map(({ licence }) => STRICT.indexOf(licence)) as [number, number];
	const names = [a, b].map(({ name, plug = 'own' }) => `${name} (${plug})`);
	return {
		by,
		says: `Joined from ${names.join(' and ')}.`,
		licence: x < 0 || y < 0 ? '' : STRICT[Math.max(x, y)]!,
		rests: [...new Set([...a.rests, ...b.rests])],
		before: [a, b].map(({ plug = 'own' }) => plug),
		thing
	};
}

export type Pair = { what: string; a: string; b: string; words: string };
const COST: readonly [keyof Cost, string][] = [
	['calls', 'draw calls'],
	['triangles', 'triangles'],
	['mb', 'megabytes on the card']
];
/** Two things or two versions of one, line by line; only what differs. */
export function beside(a: Thing, b: Thing): Pair[] {
	const out: Pair[] = [];
	const row = (what: string, x: unknown, y: unknown, words = '') => {
		if (!same(x, y)) out.push({ what, a: told(x), b: told(y), words });
	};
	row('what it is', a.says, b.says);
	row('state', a.state, b.state);
	row('what is broken', a.broke ?? 'nothing known', b.broke ?? 'nothing known');
	row('made by', a.by, b.by);
	row('made at', a.at || 'not written down', b.at || 'not written down');
	row('licence', a.licence, b.licence);
	for (const [key, what] of COST) {
		const [x, y] = [a.cost?.[key], b.cost?.[key]];
		if (x !== undefined && y !== undefined) row(what, x, y, change(x, y));
	}
	if (a.often !== undefined && b.often !== undefined)
		row('how many stand', a.often, b.often, change(a.often, b.often));
	if (a.thing !== undefined && b.thing !== undefined)
		for (const { path, was, is, words } of changes(a.thing, b.thing))
			row(say(path), was, is, words);
	return out;
}

/** Where a choice holds. With nothing said it is the whole city, in every season and shot. */
export type Where = {
	/** One shot of the films; its rows lie over those of the city. */
	shot?: string;
	season?: Season;
	/** A place and how far around it, in metres. */
	at?: { x: number; z: number; reach?: number };
};
/** The rows plugs/choice.ts reads: one table for the city, and one for each shot that has its own. */
export type Table = { world: Choices; shots: Readonly<Record<string, Choices>> };
export type Book = Table & { past: readonly Table[] };
export const UNTOUCHED: Book = { world: {}, shots: {}, past: [] };

/** The finest tile of PLANET.md: 17 cuts into four of the square that starts at 180° W, 90° N. */
const LEAF = 17;
/** The tile a point lies in, as digits: each cut adds one. */
export function tileAt(x: number, z: number, digits = LEAF): string {
	const [lon, lat] = toLonLat(x, z);
	const [i, j] = [(lon + 180) / 360, (90 - lat) / 360].map((v) => Math.floor(v * 2 ** digits));
	return Array.from({ length: digits }, (_, k) => {
		const bit = 2 ** (digits - 1 - k);
		return (Math.floor(i! / bit) % 2) + 2 * (Math.floor(j! / bit) % 2);
	}).join('');
}

/** The leaves around a place; four that fill the tile above them become that tile. */
export function tilesAround({
	x,
	z,
	reach = 0
}: {
	x: number;
	z: number;
	reach?: number;
}): string[] {
	const tiles = new Set<string>();
	// A leaf is over 200 m wide, so steps of half of that miss none.
	const n = Math.ceil(reach / 100);
	for (let i = -n; i <= n; i++)
		for (let j = -n; j <= n; j++)
			tiles.add(tileAt(x + (i / (n || 1)) * reach, z + (j / (n || 1)) * reach));
	for (let digits = LEAF - 1; digits > 0; digits--)
		for (const above of new Set([...tiles].map((t) => t.slice(0, digits)))) {
			const four = ['0', '1', '2', '3'].map((d) => above + d);
			if (!four.every((t) => tiles.has(t))) continue;
			for (const t of four) tiles.delete(t);
			tiles.add(above);
		}
	return [...tiles].sort();
}

export const layersOf = ({ world, shots }: Table, shot?: string): Choices[] =>
	shot !== undefined && Object.hasOwn(shots, shot) ? [world, shots[shot]!] : [world];

/** Which plug stands in a slot there; null is the city's own. */
export const standing = (
	book: Table,
	slot: string,
	{ shot, season, at }: Where = {}
): string | null => stands(layersOf(book, shot), slot, { season, tile: at && tileAt(at.x, at.z) });

/** Puts a plug into a slot, or with null the city's own, and remembers how it was before. */
export function choose(book: Book, slot: string, plug: string | null, where: Where = {}): Book {
	const { world, shots, past } = book;
	const { shot, season, at } = where;
	const table = { ...(shot === undefined ? world : layersOf(book, shot)[1]) };
	for (const tile of at ? tilesAround(at) : ['all']) {
		const row = `${tile}${season ? `:${season}` : ''}/${slot}`;
		delete table[row];
		// The city's own needs a row only where something wider would stand instead.
		const wider = stands(shot === undefined ? [table] : [world, table], slot, {
			season,
			tile: tile === 'all' ? '' : tile
		});
		if (plug) table[row] = plug;
		else if (wider) table[row] = 'newest';
	}
	const next: Table =
		shot === undefined ? { world: table, shots } : { world, shots: { ...shots, [shot]: table } };
	return { ...next, past: [...past, { world, shots }].slice(-100) };
}

/** Takes the last choice back; with nothing left to take back it stays as it is. */
export const undo = (book: Book): Book =>
	book.past.length ? { ...book.past.at(-1)!, past: book.past.slice(0, -1) } : book;

const ROW =
	/^(?:all|[0-3]{1,17})(?::(?:spring|summer|autumn|winter))?\/\p{L}[\p{L}\d_-]*(?:\.[\p{L}\d_ -]+){0,5}$/u;
const PLUG = /^[\w-]{1,64}$/;
const SHOT = /^[\w. -]{1,64}$/;
/** More rows than anybody chooses by hand; a link with more was not written by the library. */
const ROWS = 400;

/** Rows as a link carries them: 'all/trees=balls&the-floor~all:winter/trees=heavy'. */
export function linkOf({ world, shots }: Table): string {
	const rows = [['', world] as const, ...Object.entries(shots)].flatMap(([shot, table]) =>
		Object.entries(table).map(([row, plug]) => [shot && `${shot}~`, row, '=', plug].join(''))
	);
	return rows.sort().map(encodeURI).join('&');
}

/** Reads such a link. Strangers write links too: a row that is no choice is left out and told. */
export function readBook(link: string): { book: Book; refused: string[] } {
	const world: Record<string, string> = {};
	const shots = new Map<string, Record<string, string>>();
	const refused: string[] = [];
	let rows = 0;
	for (const part of link.replace(/^#/, '').split('&').filter(Boolean)) {
		let text = part;
		try {
			text = decodeURIComponent(part);
		} catch {
			// What cannot be read is refused below, for it holds a percent sign.
		}
		const [, shot, row = '', plug = ''] = text.match(/^(?:([^~]*)~)?([^=~]*)=(.*)$/s) ?? [];
		const sound =
			row.length < 120 &&
			ROW.test(row) &&
			PLUG.test(plug) &&
			(shot === undefined || SHOT.test(shot));
		if (!sound || ++rows > ROWS) {
			refused.push(text.slice(0, 80));
			continue;
		}
		if (shot === undefined) world[row] = plug;
		else shots.set(shot, { ...shots.get(shot), [row]: plug });
	}
	return { book: { world, shots: Object.fromEntries(shots), past: [] }, refused };
}

/** Rows for a slot that hold more narrowly than the whole city, so a wide choice can tell of them. */
export function exceptions(
	book: Table,
	slot: string
): { row: string; plug: string; shot?: string }[] {
	const of = (table: Choices, shot?: string) =>
		Object.entries(table)
			.filter(([row]) => row.endsWith(`/${slot}`) && (shot !== undefined || row !== `all/${slot}`))
			.map(([row, plug]) => ({ row, plug, ...(shot !== undefined && { shot }) }));
	return [...of(book.world), ...Object.entries(book.shots).flatMap(([s, table]) => of(table, s))];
}
