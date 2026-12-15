// G (I-234) An intent page never waits on the browser's cache.
// 2026-12-09, found on live in Safari: every intent page stayed on "Loading..." with no error.
// IntentDetail awaited the seed store (IndexedDB) before it asked the API, and IndexedDB had
// stalled, so intent.get was never sent. Now a one-shot op goes through seededFetch: the stored
// row paints while the fetch runs, the fetch never waits on the store, and the fresh row wins.
import { expect, test } from 'bun:test';
import { createSeedStore, seededFetch, type SeedStorage } from '../src/lib/live/seed';

type Row = { name: string; v: string };
const stored: Row = { name: 'I-1', v: 'stored' };
const fresh: Row = { name: 'I-1', v: 'fresh' };
const later = <T>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));

/** A storage whose reads answer as given; writes are recorded. */
function storage(get: () => Promise<string | null>) {
	const writes: string[] = [];
	const s: SeedStorage = {
		get,
		set: async (_key, value) => {
			writes.push(value);
		}
	};
	return { store: createSeedStore(s), writes };
}

test('a store that never answers does not hold the fetch', async () => {
	const { store, writes } = storage(() => new Promise(() => {}));
	const painted: Row[] = [];
	const row = await seededFetch(
		store,
		'k',
		() => later(5, fresh),
		(r) => painted.push(r)
	);
	expect(row).toEqual(fresh);
	expect(painted).toEqual([]);
	expect(writes).toEqual([JSON.stringify([fresh])]);
});

test('a store that fails paints nothing and the fetch still answers', async () => {
	const { store } = storage(() => Promise.reject(new Error('indexeddb_stalled')));
	const painted: Row[] = [];
	const row = await seededFetch(
		store,
		'k',
		() => later(5, fresh),
		(r) => painted.push(r)
	);
	expect(row).toEqual(fresh);
	expect(painted).toEqual([]);
});

test('a store faster than the fetch paints the stored row first, then the fresh one wins', async () => {
	const { store, writes } = storage(async () => JSON.stringify([stored]));
	const painted: Row[] = [];
	const row = await seededFetch(
		store,
		'k',
		() => later(20, fresh),
		(r) => painted.push(r)
	);
	expect(painted).toEqual([stored]);
	expect(row).toEqual(fresh);
	expect(writes).toEqual([JSON.stringify([fresh])]);
});

test('a store slower than the fetch never paints over the fresh row', async () => {
	const { store } = storage(() => later(20, JSON.stringify([stored])));
	const painted: Row[] = [];
	const row = await seededFetch(
		store,
		'k',
		async () => fresh,
		(r) => painted.push(r)
	);
	await later(40, null);
	expect(row).toEqual(fresh);
	expect(painted).toEqual([]);
});

test('a failed fetch is thrown to the page, which shows its error', async () => {
	const { store, writes } = storage(async () => null);
	const failing = () => Promise.reject(new Error('unauthorized'));
	await expect(seededFetch(store, 'k', failing, () => {})).rejects.toThrow('unauthorized');
	expect(writes).toEqual([]);
});
