// The app's start: one boot call for who you are, a remembered profile so a reload
// paints at once, and the seed store for stored answers. The profile
// is not a secret (id, name, role); tokens and sealed queries are never stored.
import { apiJson, type Me } from './api';
import { idbStorage } from './live/idb';
import { createSeedStore } from './live/seed';

/** Bump when a migration or a live query's columns change: old stored rows are ignored. */
export const SCHEMA = 'v10';
export const seedStore = createSeedStore(idbStorage);

const ME_KEY = 'maia-me';

export function rememberedMe(): Me | null {
	try {
		return JSON.parse(localStorage.getItem(ME_KEY) ?? 'null');
	} catch {
		return null;
	}
}

export const userKey = () => rememberedMe()?.id ?? 'anon';

/** One request: who you are. */
export async function boot(): Promise<Me> {
	const res = await apiJson<{ me: Me }>('/api/op/app.boot', { method: 'POST', body: '{}' });
	try {
		localStorage.setItem(ME_KEY, JSON.stringify(res.me));
	} catch {
		/* private mode: no remembered profile */
	}
	return res.me;
}

/**
 * Who is signed in, or null. Signed out (401/403) forgets everything; when the server cannot be
 * reached, whoever is known stays.
 */
export async function whoIs(known: Me | null): Promise<Me | null> {
	try {
		return await boot();
	} catch (e) {
		if (!/→ 40[13]$/.test(e instanceof Error ? e.message : '')) return known;
		await forget();
		return null;
	}
}

/** Sign-out: forget the profile and every stored row. */
export async function forget() {
	try {
		localStorage.removeItem(ME_KEY);
	} catch {
		/* ignore */
	}
	// the seed cache is only a speed-up; a store that cannot clear is emptied on the next load
	await seedStore.clear().catch(() => {});
}
