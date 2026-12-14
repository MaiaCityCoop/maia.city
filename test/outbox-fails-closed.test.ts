// I-451: on live a write to a service it cannot reach is an error with a trace, never dropped as
// 'none'. Elsewhere such a write is still left out.
import { beforeAll, expect, test } from 'bun:test';
import * as z from 'zod';
import { scorePr } from './helpers/fixtures';
import { actors, useLocal } from './helpers/local';
import type { OpContext } from '../api/ops/registry';

const { provide, ctx, sql, run } = useLocal('outbox-fails-closed');
const K = 'unreachable-fixture';
const live = (): OpContext => ({ ...ctx, env: 'live' });
const queued = () => sql('SELECT key FROM forge_outbox');

let outbox: typeof import('../api/ops/forge-outbox');
let engine: typeof import('../api/ops/actors');

beforeAll(async () => {
	provide('forge', null);
	outbox = await import('../api/ops/forge-outbox');
	engine = await import('../api/ops/actors');
	const { defineActor, registerActor } = await import('../api/actors');
	registerActor(
		defineActor({
			kind: K,
			description: 'Proposes a PR',
			initial: 'idle',
			data: {},
			states: ['idle'],
			transitions: [],
			messages: { propose: z.object({}) },
			effects: ['github'],
			handle: () => ({ effects: [{ adapter: 'github', write: scorePr('Effect') }] })
		})
	);
});

test('a refused write throws, is not queued and leaves a trace', async () => {
	await expect(outbox.send(live(), scorePr('Lost'))).rejects.toThrow('adapter_unreachable: github');
	expect(await queued()).toEqual([]);
	expect(await sql("SELECT title, outcome FROM trace WHERE subject='outbox:github'")).toEqual([
		{ title: 'A pr write was refused: live cannot reach github', outcome: 'fail' }
	]);
	expect(await outbox.send(ctx, scorePr('Local'))).toBe('none');
});

test('a batch is refused whole on live and left out elsewhere', async () => {
	const writes = [{ write: scorePr('Batch') }];
	const q = (text: string, params: unknown[]) => sql(text, params);
	await expect(outbox.enqueue(live(), q, writes)).rejects.toThrow('adapter_unreachable: github');
	expect(await outbox.enqueue(ctx, q, writes)).toEqual([]);
	expect(await queued()).toEqual([]);
});

test("an actor's step fails and waits, its record says why, and it goes on once reachable", async () => {
	await engine.send(ctx, { kind: K, key: 'a', type: 'propose' });
	expect(await engine.step(live(), K, 'a')).toBe('failed');
	const message = () =>
		sql('SELECT attempts, error, handled_at, retry_at FROM actor_message WHERE kind=$1', [K]);
	expect(await message()).toMatchObject([
		{ attempts: 1, error: 'adapter_unreachable: github', handled_at: null }
	]);
	expect(await sql('SELECT outcome, description FROM trace WHERE subject=$1', [`${K}:a`])).toEqual([
		{ outcome: 'fail', description: 'adapter_unreachable: github' }
	]);
	await sql('UPDATE actor_message SET retry_at=now() WHERE kind=$1', [K]);
	provide('forge', {} as never);
	expect(await engine.step(live(), K, 'a')).toBe('ok');
	expect(await queued()).toHaveLength(1);
	await sql('DELETE FROM forge_outbox');
	provide('forge', null);
});

test('intent.pr on live keeps the trace of its refusal', async () => {
	const { intentOps } = await intentPr();
	const { id: intent } = await run('intent.create', { title: 'Needs a PR', state: 'working' });
	await run('intent.claim', { intent });
	await run('intent.update', { intent, branch: 'codex/unreachable' });
	const [{ seq }] = await sql('SELECT seq FROM intent WHERE id=$1', [intent]);
	const before = await sql("SELECT id FROM trace WHERE subject='outbox:github'");
	const input = { intent, title: `Work (I-${seq})`, body: '', draft: false };
	await expect(intentOps.run({ ...live(), user: actors.admin }, input)).rejects.toThrow(
		'adapter_unreachable: github'
	);
	expect(await sql("SELECT id FROM trace WHERE subject='outbox:github'")).toHaveLength(
		before.length + 1
	);
});

async function intentPr() {
	const ops = Object.values(await import('../api/ops/intent-pr')).find(Array.isArray) as {
		name: string;
		run: (ctx: OpContext, input: object) => Promise<unknown>;
	}[];
	return { intentOps: ops.find((o) => o.name === 'intent.pr')! };
}
