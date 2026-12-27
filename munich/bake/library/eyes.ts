// Looks at what the city's code exports and knows a thing when it sees one, by its shape and never
// by a list: whatever has a name and builds itself, whatever is a row in a table of kinds, every
// slot, every room, station and film. So a new folder is in the library as soon as it is written.
import type { Episode } from '../../film/types';
import { SEASONS } from '../../library/catalogue';
import type { Slot } from '../../plugs/slot';

/** One file of the code, as a finder sees it. */
export type Module = {
	path: string;
	/** Its first comment, and the comments right above names inside it. */
	head: string;
	notes: Readonly<Record<string, string>>;
	/** Whether the city that opens in the browser uses it. */
	runs: boolean;
	/** Loaded with the page, but nobody calls what it builds. */
	rests: boolean;
	/** The layers of the picture it fills. */
	layers: readonly string[];
	uses: readonly string[];
	out: Readonly<Record<string, unknown>>;
};
export type Row = Record<string, unknown>;
export type Seen = {
	key: string;
	/** What the row was exported in: 'TRAM_CABINS'. */
	title: string;
	row: Row;
	module: Module;
	slot?: Slot<any> & { about?: About };
	table: boolean;
	/** Its family was told by the table's name and not by its own: a part of a tram. */
	of?: boolean;
};
/** What newer slots say about themselves, see plugs/families.ts. */
type About = { family?: string; lacks?: string; waits?: string };

export const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
export const isPoint = (v: unknown): v is [number, number] =>
	Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number');
const wordOf = (row: Row): string | undefined =>
	[row.name, row.key, row.title, row.id].find((v): v is string => typeof v === 'string' && !!v);
const numbers = (row: Row) => Object.values(row).filter((v) => typeof v === 'number').length;

/** A builder makes something one can stand beside; a loader or a handler does not. */
const builds = (row: Row) =>
	['make', 'build', 'show'].some((name) => typeof row[name] === 'function') && !!wordOf(row);
export const isSlot = (v: unknown): v is Slot<any> =>
	isRow(v) && isRow(v.own) && typeof v.version === 'number' && typeof v.says === 'string';
export const isEpisode = (v: unknown): v is Episode =>
	isRow(v) && Array.isArray(v.shots) && typeof v.stake === 'string';
const isShader = (v: unknown): v is string =>
	typeof v === 'string' && v.length > 200 && /\b(void|float|vec[234])\s+\w+\s*\(/.test(v);
/** The map's own shapes are where things stand, and no things themselves. */
const isMapped = (row: Row) =>
	['ring', 'rings', 'line', 'outline', 'mapped', 'x0'].some((name) => name in row);
/** Rows for the seasons, for the strength of the card or for the sides of a thing are no kinds. */
const DRESS = new Set<string>([
	...SEASONS,
	...['high', 'medium', 'low', 'front', 'back', 'left', 'right', 'near', 'far', 'day', 'night']
]);

/** Whether an exported object is a table of kinds: rows with the same numbers, each under its name. */
function isTable(name: string, value: Row): boolean {
	const rows = Object.entries(value);
	if (!/^[A-Z][A-Z_]+$/.test(name) || rows.length < 2) return false;
	if (rows.some(([key, row]) => /^\d/.test(key) || DRESS.has(key) || !isRow(row))) return false;
	const [first, ...rest] = rows.map(([, row]) => row as Row);
	const shared = Object.keys(first!).filter((k) => rest.every((row) => k in row));
	return shared.length > 2 && rows.every(([, row]) => numbers(row as Row) > 1);
}

/** Every thing one file brings. */
export function look(module: Module): Seen[] {
	const out: Seen[] = [];
	for (const [name, value] of Object.entries(module.out)) {
		const see = (key: string, row: Row, more: Partial<Seen> = {}) =>
			out.push({ key, title: name, row, module, table: false, ...more });
		if (isSlot(value)) {
			for (const [key, own] of Object.entries(value.own))
				see(key, isRow(own) ? own : { own }, { slot: value });
		} else if (isEpisode(value)) see(value.id, value as unknown as Row);
		else if (isShader(value)) see(name, { shader: value });
		else if (Array.isArray(value)) {
			const rows = value.filter((row): row is Row => isRow(row) && !!wordOf(row));
			for (const row of rows)
				if (isEpisode(row)) see(row.id, row as unknown as Row);
				else if (builds(row)) see(wordOf(row)!, row);
				else if (rows.length > 1 && !isMapped(row) && numbers(row) > 1 && /^[A-Z_]+$/.test(name))
					see(wordOf(row)!, row, { table: true });
		} else if (!isRow(value)) continue;
		else if (builds(value)) see(wordOf(value)!, value);
		else if (isTable(name, value))
			for (const [key, row] of Object.entries(value)) see(key, row as Row, { table: true });
	}
	return out;
}
