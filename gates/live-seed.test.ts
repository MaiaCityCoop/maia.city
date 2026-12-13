// G-7 (I-18) Pages paint from the last rows at once, then live data replaces them; only rows
// are stored, never handles or tokens. Spec for src/lib/live/seed.ts.
import { expect, test } from 'bun:test';
import { createSeedStore, seedKey, seeded } from '../src/lib/live/seed';
import type { LiveStatus, LiveSubscription } from '../src/lib/live/types';

type Row = { id: string; title: string };
type Listener = (s: { rows: Row[]; status: LiveStatus; error: string | null }) => void;

function memory() {
	const m = new Map<string, string>();
	return {
		map: m,
		get: async (k: string) => m.get(k) ?? null,
		set: async (k: string, v: string) => void m.set(k, v)
	};
}

/** A subscription whose updates the test pushes by hand. */
function fake() {
	const listeners = new Set<Listener>();
	const sub: LiveSubscription<Row> = {
		onChange: (l) => {
			listeners.add(l);
			return () => listeners.delete(l);
		},
		awaitTxId: async () => {},
		close: () => listeners.clear()
	};
	return {
		sub,
		emit: (rows: Row[], status: LiveStatus) =>
			listeners.forEach((l) => l({ rows, status, error: null }))
	};
}

test('keys are per user, query and schema version', () => {
	expect(seedKey('u1', 'intent.live', 'v1')).not.toBe(seedKey('u2', 'intent.live', 'v1'));
	expect(seedKey('u1', 'intent.live', 'v1')).not.toBe(seedKey('u1', 'intent.live_gates', 'v1'));
	expect(seedKey('u1', 'intent.live', 'v1')).not.toBe(seedKey('u1', 'intent.live', 'v2'));
});

test('stored rows paint at once as connecting, before the network answers', async () => {
	const storage = memory();
	const store = createSeedStore(storage);
	const key = seedKey('u1', 'intent.live', 'v1');
	await store.save(key, [{ id: 'a', title: 'Cached' }]);
	const seed = seeded<Row>(() => new Promise(() => {}), store, key);
	const first = await new Promise<Parameters<Listener>[0]>((resolve) => seed.onChange(resolve));
	expect(first).toMatchObject({ rows: [{ id: 'a', title: 'Cached' }], status: 'connecting' });
	seed.close();
});

test('live rows replace the seed and are stored; nothing but rows is ever stored', async () => {
	const storage = memory();
	const store = createSeedStore(storage);
	const key = seedKey('u1', 'intent.live', 'v1');
	const f = fake();
	await store.save(key, [{ id: 'a', title: 'Cached' }]);
	const seen: Parameters<Listener>[0][] = [];
	const seed = seeded<Row>(async () => f.sub, store, key);
	await new Promise<void>((resolve) =>
		seed.onChange((s) => {
			seen.push(s);
			resolve();
		})
	);
	expect(seen[0].status).toBe('connecting');
	await seed.awaitTxId('1', 1000);
	f.emit([{ id: 'b', title: 'Live' }], 'live');
	expect(seen.at(-1)).toMatchObject({ rows: [{ id: 'b', title: 'Live' }], status: 'live' });
	expect(await store.load<Row>(key)).toEqual([{ id: 'b', title: 'Live' }]);
	for (const v of storage.map.values()) expect(v).not.toMatch(/sealed|"kind"|Bearer|eyJ/);
	await expect(store.save(key, { kind: 'neon', sealed: 'x' } as never)).rejects.toThrow();
});
