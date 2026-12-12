// I-312, I-326: the one data layer of the frontend. Every view asks live through op (the same ops
// the MCP offers), reads a query through query() (loading, error, a seed from IndexedDB, polling
// only while the tab is visible) and runs a change through action (busy, error). What a caught
// error says is written here once (errorText); a view draws it with <Async> or the global .error.
import { apiJson } from './api';
import { seededFetch, seedKey } from './live/seed';
import { SCHEMA, seedStore, userKey } from './session';

/** What a caught error says, for the page to show. */
export function errorText(e: unknown) {
	return e instanceof Error ? e.message : String(e);
}

/** Runs one op through the API (the same ops the MCP offers). */
export const op = <T>(name: string, input: object = {}) =>
	apiJson<T>(`/api/op/${name}`, { method: 'POST', body: JSON.stringify(input) });

/**
 * I-198: every row of a paged list op (G-230), in order: asks page after page until a page comes
 * back shorter than the limit. For a view that shows the whole list.
 */
export async function allPages<T>(name: string, input: object = {}, limit = 500): Promise<T[]> {
	const rows: T[] = [];
	for (let offset = 0; ; offset += limit) {
		const page = await op<T[]>(name, { ...input, limit, cursor: String(offset) });
		rows.push(...page);
		if (page.length < limit) return rows;
	}
}

function poll(refresh: () => void, every: number) {
	const tick = () => {
		if (!document.hidden) refresh();
	};
	const timer = setInterval(tick, every);
	document.addEventListener('visibilitychange', tick);
	return () => {
		clearInterval(timer);
		document.removeEventListener('visibilitychange', tick);
	};
}

/** A local clock with the same visibility and teardown rules as a live query. */
export function visibleInterval(refresh: () => void, every: number) {
	$effect(() => poll(refresh, every));
}

export type Query<T> = {
	/** The last answer; undefined until the first one (or the stored seed) arrives. */
	readonly value: T | undefined;
	/** What the last failed fetch said; null once one succeeds. */
	readonly error: string | null;
	/** A fetch is running. */
	readonly loading: boolean;
	/** Fetch again now. */
	reload: () => Promise<void>;
};

/**
 * A query a view reads. Call it while a component starts: it fetches at once, again whenever the
 * reactive values fn reads change, and every `every` ms while the tab is visible (and as soon as
 * the tab shows again). With `seed` (a name for the query) the stored answer paints at once from
 * IndexedDB while the fetch runs (I-234), and the fresh answer is stored for the next load.
 */
export function query<T>(
	fn: () => Promise<T>,
	{ seed, every }: { seed?: string; every?: number } = {}
): Query<T> {
	let value = $state<T | undefined>();
	let error = $state<string | null>(null);
	let loading = $state(true);
	let latest = 0;

	async function reload() {
		const run = ++latest;
		loading = true;
		try {
			const fresh = seed
				? await seededFetch(seedStore, seedKey(userKey(), seed, SCHEMA), fn, (stored) => {
						if (value === undefined && run === latest) value = stored;
					})
				: await fn();
			if (run !== latest) return;
			value = fresh;
			error = null;
		} catch (e) {
			if (run === latest) error = errorText(e);
		} finally {
			if (run === latest) loading = false;
		}
	}

	$effect(() => {
		void reload(); // its failure is shown as error
		if (!every) return;
		return poll(reload, every);
	});

	return {
		get value() {
			return value;
		},
		get error() {
			return error;
		},
		get loading() {
			return loading;
		},
		reload
	};
}

export type Action<A extends unknown[], T> = {
	/** Runs the change; answers its result, or undefined when it failed (error says why). */
	run: (...args: A) => Promise<T | undefined>;
	readonly busy: boolean;
	readonly error: string | null;
};

/** A change a view runs: busy while it runs, its error kept for the view to show. */
export function action<A extends unknown[], T>(fn: (...args: A) => Promise<T>): Action<A, T> {
	let busy = $state(false);
	let error = $state<string | null>(null);
	return {
		async run(...args: A) {
			busy = true;
			error = null;
			try {
				return await fn(...args);
			} catch (e) {
				error = errorText(e);
				return undefined;
			} finally {
				busy = false;
			}
		},
		get busy() {
			return busy;
		},
		get error() {
			return error;
		}
	};
}
