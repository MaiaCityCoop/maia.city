// What somebody chose for their own city, kept in their browser. A choice is one flat row as in
// plugs/choice.ts, and every step is kept, so each can be taken back. The running city reads the
// rows when it opens and hears of new ones at once, also in another tab.
import type { Choices } from '../../plugs/choice';

const KEY = 'munich.choices';
/** Steps one can go back. */
const STEPS = 50;

type Shelf = Pick<Storage, 'getItem' | 'setItem'>;
export type Kept = { now: Choices; before: Choices[] };

const sound = (rows: unknown): Choices =>
	Object.fromEntries(
		Object.entries((rows ?? {}) as Record<string, unknown>).filter(
			(row): row is [string, string] => typeof row[1] === 'string' && row[0].includes('/')
		)
	);

export function load(shelf: Shelf): Kept {
	try {
		const { now, before } = JSON.parse(shelf.getItem(KEY) ?? '{}');
		return { now: sound(now), before: (Array.isArray(before) ? before : []).map(sound) };
	} catch {
		return { now: {}, before: [] };
	}
}

function keep(shelf: Shelf, kept: Kept): Choices {
	shelf.setItem(KEY, JSON.stringify(kept));
	return kept.now;
}

/** Puts a plug into a slot everywhere; without a name the city's own stands there again. */
export function use(shelf: Shelf, slot: string, name: string | null): Choices {
	const { now, before } = load(shelf);
	const { [`all/${slot}`]: _, ...rest } = now;
	const next = name ? { ...rest, [`all/${slot}`]: name } : rest;
	return keep(shelf, { now: next, before: [...before, now].slice(-STEPS) });
}

/** Takes the last step back. */
export function undo(shelf: Shelf): Choices {
	const { before } = load(shelf);
	return keep(shelf, { now: before.at(-1) ?? {}, before: before.slice(0, -1) });
}

const EVENT = 'munich-choices';
/** Tells the rest of this page; other tabs hear it from the browser's own `storage` event. */
export const tell = () => dispatchEvent(new Event(EVENT));

/** Calls back with the choices now and whenever they change, until the returned function is called. */
export function listen(heard: (choices: Choices) => void): () => void {
	const stop = new AbortController();
	const { signal } = stop;
	const now = () => heard(load(localStorage).now);
	addEventListener(EVENT, now, { signal });
	window.addEventListener('storage', (e) => e.key === KEY && now(), { signal });
	now();
	return () => stop.abort();
}
