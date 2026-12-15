// I-451: on live a write to a service it cannot reach is an error, never dropped. Elsewhere such a
// write is still left out.
import { beforeAll, expect, test } from 'bun:test';
import * as z from 'zod';
import { useLocal } from './helpers/local';
import type { OpContext } from '../api/ops/registry';
import type { PolarWrite } from '../api/ops/billing-events';

const { provide, ctx, sql } = useLocal('outbox-fails-closed');
const K = 'unreachable-fixture';
const live = (): OpContext => ({ ...ctx, env: 'live' });
const queued = () => sql('SELECT key FROM forge_outbox');
const sync = (commit: string): PolarWrite => ({ kind: 'polar', op: 'sync', commit });

let outbox: typeof import('../api/ops/forge-outbox');
let engine: typeof import('../api/ops/actors');

beforeAll(async () => {
	provide('polar', null as never);
	outbox = await import('../api/ops/forge-outbox');
	engine = await import('../api/ops/actors');
	const { defineActor, registerActor } = await import('../api/actors');
	registerActor(
		defineActor({
			kind: K,
			description: 'Syncs billing',
			initial: 'idle',
			data: {},
			states: ['idle'],
			transitions: [],
			messages: { sync: z.object({}) },
			effects: ['polar'],
			handle: () => ({ effects: [{ adapter: 'polar', write: sync('effect') }] })
		})
	);
});

test('a batch is refused whole on live and left out elsewhere', async () => {
	const writes = [{ write: sync('batch') }];
	const q = (text: string, params: unknown[]) => sql(text, params);
	await expect(outbox.enqueue(live(), q, writes)).rejects.toThrow('adapter_unreachable: polar');
	expect(await outbox.enqueue(ctx, q, writes)).toEqual([]);
	expect(await queued()).toEqual([]);
});

test("an actor's step fails and waits, its record says why, and it goes on once reachable", async () => {
	await engine.send(ctx, { kind: K, key: 'a', type: 'sync' });
	expect(await engine.step(live(), K, 'a')).toBe('failed');
	const message = () =>
		sql('SELECT attempts, error, handled_at, retry_at FROM actor_message WHERE kind=$1', [K]);
	expect(await message()).toMatchObject([
		{ attempts: 1, error: 'adapter_unreachable: polar', handled_at: null }
	]);
	expect(await sql('SELECT outcome, description FROM trace WHERE subject=$1', [`${K}:a`])).toEqual([
		{ outcome: 'fail', description: 'adapter_unreachable: polar' }
	]);
	await sql('UPDATE actor_message SET retry_at=now() WHERE kind=$1', [K]);
	provide('polar', {} as never);
	expect(await engine.step(live(), K, 'a')).toBe('ok');
	expect(await queued()).toHaveLength(1);
	await sql('DELETE FROM forge_outbox');
	provide('polar', null as never);
});
