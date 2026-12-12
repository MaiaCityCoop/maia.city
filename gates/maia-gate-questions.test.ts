import { seedVerdict } from '../test/helpers/historical';
// I-233: avenMAIA answers a question about the gate library in one turn. Seen 2026-12-09: asked
// "list the ratchet gates that go towards 0 or 1 but are not there yet", she ran out of her 8 steps
// twice. Her steps (maia_message) show why: gate.list carries no measured value, and four of her
// calls asked for fields ("gates.name", "result.name") that matched nothing, so each answered a list
// of empty objects and she tried again. Now gate.library { ratchet: true } answers every active
// ratchet with its rule, baseline and last value on main in one call; fields that match nothing are
// refused, naming the keys the result has; and a tool result too long for her is cut saying so.
import { beforeAll, expect, test } from 'bun:test';
import { activeGate } from '../test/helpers/active-gate';
import { claims } from '../test/helpers/fixtures';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

let setAiGateway: (g: any) => void;
const admin: User = { id: 'u-gate-q', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run: runOp, ctx } = useLocal('gate-questions', {
	as: admin,
	env: { REDPILL_API_KEY: 'rp-test' }
});
const main = (sha: string) => claims.main(sha.repeat(40), { runId: `q-${sha}` });

beforeAll(async () => {
	({ setAiGateway } = await import('../api/ai'));
});

const define = (title: string, rule: string, runner = 'metric') =>
	activeGate(admin, {
		title,
		description: 'x'.repeat(1000),
		runner,
		spec: { path: `gates/${title}.ts` },
		rule,
		strength: runner === 'test' ? 'tested' : 'measured',
		scope: 'global',
		source: { base64: Buffer.from(title).toString('base64') }
	});

const report = (g: { id: string; def_hash: string }, value: number, sha: string) =>
	seedVerdict(ctx, { gate_id: g.id, def_hash: g.def_hash, value }, main(sha));

test('gate.library { ratchet: true } answers only active ratchets, with rule, baseline and value on main', async () => {
	const count = await define('q-count', '<= 14');
	const rate = await define('q-rate', '>= 0.9');
	const exact = await define('q-exact', '== 0');
	await report(count, 14, 'a');
	await report(count, 12, 'b');
	await report(rate, 0.93, 'a');
	await report(exact, 0, 'a');

	await ctx.db.query('update gate set baseline=12 where id=$1', [count.id]);
	await ctx.db.query(
		'insert into baseline(id,gate_id,value,commit_sha) values(gen_random_uuid(),$1,12,$2)',
		[count.id, '1'.repeat(40)]
	);
	const lib = await runOp('gate.library', { ratchet: true, limit: 500 }, admin);
	const names = lib.map((g: { id: string }) => g.id);
	expect(names).toEqual(expect.arrayContaining([count.id, rate.id]));
	expect(names).not.toContain(exact.id);
	expect(lib.every((g: { state: string }) => g.state === 'active')).toBe(true);
	expect(lib.every((g: { rule: string }) => !g.rule.startsWith('=='))).toBe(true);
	const c = lib.find((g: { id: string }) => g.id === count.id);
	expect(c).toMatchObject({ rule: '<= 14', baseline: 12, main: 12 });
	expect(lib.find((g: { id: string }) => g.id === rate.id)).toMatchObject({ main: 0.93 });

	// Paging still works on the filtered list.
	const first = await runOp('gate.library', { ratchet: true, limit: 1 }, admin);
	const second = await runOp('gate.library', { ratchet: true, limit: 1, cursor: '1' }, admin);
	expect([first.length, second.length]).toEqual([1, 1]);
	expect(first[0].id).not.toBe(second[0].id);
});

test('fields that match nothing are refused, naming the keys the result has', async () => {
	const { executeOps } = await import('../api/agent-tools');
	const r = await executeOps(admin as never, [
		{ op: 'gate.list', input: { limit: 5 }, fields: ['gates.name', 'result.title'] }
	]);
	expect(r.results[0].ok).toBe(false);
	const error = (r.results[0] as { error: string }).error;
	expect(error).toContain('bad_input: fields gates.name, result.title match nothing');
	expect(error).toContain('name');
	expect(error).toContain('rule');
	// A path that matches keeps working, and an empty result is no mistake.
	const ok = await executeOps(admin as never, [
		{ op: 'gate.list', input: { limit: 5 }, fields: ['name', 'rule'] },
		{ op: 'decision.list', input: {}, fields: ['intents.name'] }
	]);
	expect(ok.results.every((x) => x.ok)).toBe(true);
	expect((ok.results[0] as { result: object[] }).result[0]).toHaveProperty('name');
});

test('a tool result too long for her is cut and says so, never cut silently', async () => {
	const { runCalls, TOOL_RESULT_MAX } = await import('../api/ops/maia-tools');
	const convo: { role: string; content: string | null }[] = [];
	await runCalls({
		as: admin as never,
		run: async () => ({ ok: true, changed: [], result: { rows: 'y'.repeat(TOOL_RESULT_MAX * 2) } }),
		calls: [{ id: 'c1', type: 'function', function: { name: 'execute', arguments: '{}' } }],
		round: 0,
		steps: [],
		convo: convo as never,
		emit: () => {}
	});
	const content = convo[0].content ?? '';
	expect(content.length).toBeLessThan(TOOL_RESULT_MAX + 300);
	expect(content).toContain('[cut:');
	expect(content).toContain('fields');
});

test('the ratchet question is answered in one turn, in three steps, from one small read', async () => {
	for (let n = 0; n < 40; n++) await define(`q-filler-${n}`, '== 1', 'test');
	const tool: string[] = [];
	const call = (name: string, args: unknown) => ({
		role: 'assistant',
		content: null,
		tool_calls: [
			{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }
		]
	});
	const turns = [
		call('search', { query: 'gate.library ratchet' }),
		call('execute', {
			calls: [
				{
					op: 'gate.library',
					input: { ratchet: true, limit: 500 },
					fields: ['name', 'title', 'rule', 'baseline', 'main']
				}
			]
		}),
		{ role: 'assistant', content: 'These ratchets are not at their target yet: q-count, q-rate.' }
	];
	let i = 0;
	setAiGateway({
		chat: async (o: { messages: { role: string; content: string | null }[] }) => {
			const last = o.messages.at(-1);
			if (last?.role === 'tool') tool.push(last.content ?? '');
			return { message: turns[i++] ?? { role: 'assistant', content: 'Done.' }, verified: true };
		}
	});
	const out = await runOp(
		'maia.chat',
		{ message: 'list the ratchet gates that go towards 0 or 1 but are not there yet' },
		{ ...admin }
	);
	setAiGateway(null);
	const search = JSON.parse(tool[0]).operations.find(
		(o: { name: string }) => o.name === 'gate.library'
	);
	expect(search.description).toContain('ratchet');
	expect(search.input.properties).toHaveProperty('ratchet');
	const read = JSON.parse(tool[1]).results[0];
	expect(read.ok).toBe(true);
	expect(read.result.length).toBeGreaterThanOrEqual(2);
	expect(read.result.every((g: { rule: string }) => !g.rule.startsWith('=='))).toBe(true);
	expect(tool[1].length).toBeLessThan(8000);
	expect(out.steps).toHaveLength(2);
	expect(out.reply).toContain('q-count');
});
