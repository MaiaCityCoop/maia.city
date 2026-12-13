// The app's start (I-18): one boot call for who you are and the live handles, a remembered
// profile so a reload paints at once, and the seed store for live query rows. The profile
// is not a secret (id, name, role); tokens and sealed queries are never stored.
import { apiJson, type Me } from './api';
import { idbStorage } from './live/idb';
import { createSeedStore } from './live/seed';
import type { LiveHandle } from './live/types';

/** Bump when a migration or a live query's columns change: old stored rows are ignored. */
export const SCHEMA = 'v9';
export const seedStore = createSeedStore(idbStorage);

const ME_KEY = 'maia-me';
const handles = new Map<string, LiveHandle>();

export function rememberedMe(): Me | null {
	try {
		return JSON.parse(localStorage.getItem(ME_KEY) ?? 'null');
	} catch {
		return null;
	}
}

export const userKey = () => rememberedMe()?.id ?? 'anon';

/** One request: who you are plus a live handle for every query the board opens. */
export async function boot(): Promise<Me> {
	const res = await apiJson<{ me: Me; live: Record<string, LiveHandle> }>('/api/op/app.boot', {
		method: 'POST',
		body: '{}'
	});
	handles.clear();
	for (const [op, h] of Object.entries(res.live)) handles.set(op, h);
	try {
		localStorage.setItem(ME_KEY, JSON.stringify(res.me));
	} catch {
		/* private mode: no remembered profile */
	}
	return res.me;
}

/** A boot handle is used once; renewals and later subscriptions seal anew. */
export function takeHandle(op: string): LiveHandle | undefined {
	const h = handles.get(op);
	handles.delete(op);
	return h;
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
