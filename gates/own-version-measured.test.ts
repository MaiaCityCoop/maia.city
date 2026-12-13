import { expectOnlyVerifiers } from '../test/helpers/forge-effects';
import { seedVerdict, historicalPR } from '../test/helpers/historical';
import { expect, test } from 'bun:test';

import type { User } from '../api/identity';
import { b64, gateDef, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const person: User = { id: 'u-ov', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const recorder = recordingForge();
const { run, ctx, sql } = useLocal('gate-ownversion', { as: person, forge: recorder.forge });

const version = (n: number, intent: string, text: string, id?: string) =>
	run('gate.define', {
		...(id ? { id } : {}),
		intent,
		...gateDef(`gates/own-${n}.test.ts`, { title: `own ${n}`, source: { base64: b64(text) } })
	}) as Promise<{ id: string; def_hash: string }>;

/** A working intent on PR n with one gate of its own and its one todo done. */
async function building(n: number) {
	const { id } = await run('intent.create', {
		title: `Own version ${n}`,
		research: 'Read.',
		goal: '## First principles\nOne version.'
	});
	const t = await run('todo.add', { intent: id, title: 'Build it' });
	const g = await version(n, id, `// own ${n} v1`);
	await run('intent.move', { intent: id, state: 'defined' });
	await run('intent.move', { intent: id, state: 'working' });
	await run('todo.update', { id: t.id, done: true });
	await seedVerdict(
		ctx,
		{ gate_id: g.id, def_hash: g.def_hash, value: 1 },
		historicalPR(n, '8'.repeat(40), 'run' + n)
	);
	await run('intent.update', { intent: id, pr_number: n });
	const name = (await run('intent.get', { intent: id })).gates.find((x: any) => x.id === g.id).name;
	return { id: id as string, gate: g.id, name: name as string };
}

test('an earlier green verdict cannot satisfy a later proposal, nor can withdrawal post a branch check', async () => {
	const { openWork } = await import('../api/ops/open-work');
	const w = await building(952);
	expect(await openWork(ctx, w.id)).toEqual([]);
	const next = await version(952, w.id, '// own 952 v2', w.gate);
	expect(await openWork(ctx, w.id)).toEqual(['gate: ' + w.name]);
	await expect(run('intent.move', { intent: w.id, state: 'merged' })).rejects.toThrow(/open_work/);
	await seedVerdict(
		ctx,
		{ gate_id: w.gate, def_hash: next.def_hash, value: 1 },
		historicalPR(952, '7'.repeat(40), 'second')
	);
	expect(await openWork(ctx, w.id)).toEqual([]);
	await run('gate.withdraw', { id: w.gate, intent: w.id });
	await expectOnlyVerifiers(sql, recorder);
});
