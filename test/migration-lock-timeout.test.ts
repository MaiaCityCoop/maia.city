// I-467: a migration that cannot have its tables soon gives up whole, instead of holding up live.
import { expect, test } from 'bun:test';
import type pg from 'pg';

function pool(fail: boolean) {
	const asked: string[] = [];
	const query = async (text: string) => {
		asked.push(text.split('\n')[0].slice(0, 60));
		if (fail && asked.at(-2)?.startsWith('SET LOCAL'))
			throw Error('canceling statement due to lock timeout');
		return { rows: [] };
	};
	const client = { query, release: () => asked.push('released') };
	return { asked, pool: { query, connect: async () => client } as unknown as pg.Pool };
}

test('every migration sets its lock timeout inside its own transaction, before it changes anything', async () => {
	const { LOCK_TIMEOUT, migrate } = await import('../api/migrations');
	const { asked, pool: db } = pool(false);
	await migrate(db, { accounts: false, seed: false, log: () => {} });
	const begins = asked.flatMap((q, n) => (q === 'BEGIN' ? [n] : []));
	expect(begins.length).toBeGreaterThan(20);
	for (const n of begins) expect(asked[n + 1]).toBe(`SET LOCAL lock_timeout='${LOCK_TIMEOUT}'`);
});

test('one that runs into it rolls back, frees its connection and stops the ones after it', async () => {
	const { migrate } = await import('../api/migrations');
	const { asked, pool: db } = pool(true);
	await expect(migrate(db, { accounts: false, seed: false, log: () => {} })).rejects.toThrow(
		'lock timeout'
	);
	expect(asked.slice(-2)).toEqual(['ROLLBACK', 'released']);
	expect(asked.filter((q) => q === 'BEGIN')).toHaveLength(1);
	expect(asked).not.toContain('COMMIT');
});
