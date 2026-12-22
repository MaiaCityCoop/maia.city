// The browser's seed storage: one IndexedDB object store of JSON strings. Falls back to
// nothing (no seeding) where IndexedDB is unavailable, e.g. private windows.
import type { SeedStorage } from './seed';

const DB = 'maia-seed';
const STORE = 'rows';

/** How long an open may take before the seed counts as absent. */
const OPEN_MS = 3000;
let connection: Promise<IDBDatabase> | null = null;

/**
 * One connection per page, reopened once the browser closes it. Opening one per read and
 * write and never closing any is what let Safari's IndexedDB stall; a stalled open gives up after
 * OPEN_MS, so a caller sees no seed instead of waiting forever.
 */
function open(): Promise<IDBDatabase> {
	connection ??= new Promise<IDBDatabase>((resolve, reject) => {
		let late = false;
		const timer = setTimeout(() => {
			late = true;
			reject(new Error('indexeddb_stalled'));
		}, OPEN_MS);
		const req = indexedDB.open(DB, 1);
		req.onupgradeneeded = () => req.result.createObjectStore(STORE);
		req.onsuccess = () => {
			clearTimeout(timer);
			const db = req.result;
			if (late) return db.close();
			db.onclose = () => (connection = null);
			db.onversionchange = () => {
				db.close();
				connection = null;
			};
			resolve(db);
		};
		req.onerror = () => {
			clearTimeout(timer);
			reject(req.error);
		};
	}).catch((e) => {
		connection = null;
		throw e;
	});
	return connection;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	return open().then(
		(db) =>
			new Promise<T>((resolve, reject) => {
				let req: IDBRequest<T>;
				try {
					req = fn(db.transaction(STORE, mode).objectStore(STORE));
				} catch (e) {
					// A connection the browser is closing refuses transactions: open a new one next time.
					connection = null;
					return reject(e);
				}
				req.onsuccess = () => resolve(req.result);
				req.onerror = () => reject(req.error);
			})
	);
}

export const idbStorage: SeedStorage = {
	get: (key) =>
		typeof indexedDB === 'undefined'
			? Promise.resolve(null)
			: run<string | undefined>('readonly', (s) => s.get(key)).then(
					(v) => v ?? null,
					() => null
				),
	set: (key, value) =>
		typeof indexedDB === 'undefined'
			? Promise.resolve()
			: run('readwrite', (s) => s.put(value, key)).then(
					() => undefined,
					() => undefined
				),
	clear: () =>
		typeof indexedDB === 'undefined'
			? Promise.resolve()
			: run('readwrite', (s) => s.clear()).then(
					() => undefined,
					() => undefined
				)
};
