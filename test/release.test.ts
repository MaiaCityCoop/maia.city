// When the page moves on to a new release: the start page comes from a cache that is up to ten minutes
// old, so the app looks for itself whenever somebody comes to it.
import { expect, test } from 'bun:test';
import { arrivesAtNew, shouldReload } from '../src/lib/release';

const store = () => {
	const all = new Map<string, string>();
	return {
		getItem: (k: string) => all.get(k) ?? null,
		setItem: (k: string, v: string) => void all.set(k, v),
		removeItem: (k: string) => void all.delete(k)
	};
};

test('whoever arrives gets a newer release at once, but never in a circle', async () => {
	const kept = store();
	const newer = async () => true;
	expect(await arrivesAtNew(newer, kept)).toBe(true);
	// Loaded again and still old: the new one is not everywhere yet, so it stays as it is.
	expect(await arrivesAtNew(newer, kept)).toBe(false);
	expect(await arrivesAtNew(async () => false, kept)).toBe(false);
	expect(await arrivesAtNew(newer, kept)).toBe(true);
});

test('without a network nothing happens', async () => {
	expect(await arrivesAtNew(() => Promise.reject(new Error('offline')), store())).toBe(false);
});

test('an open tab moves on while nobody looks or between views, never during a chat', () => {
	const is = { updated: true, hidden: false, navigating: false, busy: false };
	expect(shouldReload(is)).toBe(false);
	expect(shouldReload({ ...is, hidden: true })).toBe(true);
	expect(shouldReload({ ...is, navigating: true })).toBe(true);
	expect(shouldReload({ ...is, navigating: true, busy: true })).toBe(false);
});
