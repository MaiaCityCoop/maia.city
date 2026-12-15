// G (I-171) Batch reads: one execute call reads many records, and only the fields asked for.
// Seen 2026-12-09: reading 170 records took 170 calls, 20 per execute, and each batch of 20
// answered megabytes. Now every call to execute takes two standard options, for every query op, in
// one place (api/agent-tools):
//   - each: run the same query once per input (merged over input), at most EACH_MAX, in order;
//     a failed item answers { error } in its slot and the rest still run. Mutations refuse it.
//   - fields: keep only the named paths ("accounts.url"), walking through arrays.
// avenMAIA is no exception: her execute is everyone's, each and fields included, and what she may
// run is decided by the same authorize, from her group, never more than her person's.
// Deny by default (I-173) holds for a batch: the op is authorized once before any item runs, and
// runOp authorizes every item again.
import { expect, test } from 'bun:test';
import { useBrain } from '../test/helpers/brain';

const { run } = useBrain('batch-reads');

const traveler = { id: 'u-tess', name: 'Tess', role: 'traveler', liveRole: 'traveler' };

async function execute(calls: Record<string, unknown>[], user?: object) {
	const { executeOps } = await import('../api/agent-tools');
	const { ada } = await import('../test/helpers/brain');
	return executeOps((user ?? ada) as never, calls as never);
}

let made = 0;
async function seed(n: number) {
	const ids: string[] = [];
	for (let i = 0; i < n; i++) {
		const k = made++;
		const { id } = await run('identity.create', {
			kind: 'human',
			name: `Batch ${k}`,
			note: `Note ${k}. ${'What we read and measured. '.repeat(20)}`,
			links: [`https://batch-${k}.example.com`]
		});
		ids.push(id);
	}
	return ids;
}
const missing = '00000000-0000-4000-8000-000000000000';

test('fields keeps only the named paths, through arrays', async () => {
	const [id] = await seed(1);
	const whole = await execute([{ op: 'identity.get', input: { id } }]);
	const picked = await execute([
		{ op: 'identity.get', input: { id }, fields: ['id', 'name', 'accounts.url'] }
	]);
	const r = (picked.results[0] as { result: Record<string, unknown> }).result;
	expect(Object.keys(r).sort()).toEqual(['accounts', 'id', 'name']);
	expect(r.id).toBe(id);
	expect(r.accounts).toHaveLength(1);
	for (const a of r.accounts as Record<string, unknown>[]) expect(Object.keys(a)).toEqual(['url']);
	// The note and the other account fields are gone, so it is smaller.
	const text = JSON.stringify(picked);
	expect(text).not.toContain('What we read and measured.');
	expect(text.length).toBeLessThan(JSON.stringify(whole).length);
	// On a list, fields applies to each row.
	const list = await execute([{ op: 'identity.list', fields: ['name', 'kind'] }]);
	for (const row of (list.results[0] as { result: Record<string, unknown>[] }).result)
		expect(Object.keys(row).sort()).toEqual(['kind', 'name']);
});

test('each reads many in one call, in order; a missing one answers its error in its slot', async () => {
	const ids = await seed(25);
	const each = [...ids.map((id) => ({ id })), { id: missing }];
	const r = await execute([{ op: 'identity.get', each, fields: ['id', 'accounts.url'] }]);
	expect('stoppedAt' in r).toBe(false);
	const rows = (r.results[0] as { ok: boolean; result: Record<string, unknown>[] }).result;
	expect(rows).toHaveLength(26);
	expect(rows.slice(0, 25).map((x) => x.id)).toEqual(ids);
	expect((rows[0].accounts as unknown[]).length).toBe(1);
	expect(rows[25]).toEqual({ error: 'not_found' });
});

test('each merges every item over input', async () => {
	const ids = await seed(2);
	const r = await execute([
		{ op: 'identity.get', input: { id: ids[0] }, each: [{}, { id: ids[1] }], fields: ['id'] }
	]);
	expect((r.results[0] as { result: unknown }).result).toEqual([{ id: ids[0] }, { id: ids[1] }]);
});

test('each is for queries: a mutation with each is refused and writes nothing', async () => {
	const r = await execute([
		{
			op: 'identity.create',
			each: [
				{ kind: 'human', name: 'A', links: ['https://each-a.example.com'] },
				{ kind: 'human', name: 'B', links: ['https://each-b.example.com'] }
			]
		}
	]);
	expect(r).toMatchObject({ stoppedAt: 0, results: [{ ok: false, error: 'each_is_for_queries' }] });
	const names = (
		(await execute([{ op: 'identity.list', fields: ['name'] }])).results[0] as {
			result: { name: string }[];
		}
	).result.map((i) => i.name);
	expect(names).not.toContain('A');
	expect(names).not.toContain('B');
});

test('each is bounded and needs a known op', async () => {
	const { EACH_MAX } = await import('../api/agent-tools');
	const long = Array.from({ length: EACH_MAX + 1 }, () => ({ id: missing }));
	expect((await execute([{ op: 'identity.get', each: long }])).results[0]).toMatchObject({
		ok: false,
		error: 'each_too_long'
	});
	expect((await execute([{ op: 'nope.get', each: [{}] }])).results[0]).toMatchObject({
		ok: false,
		error: 'unknown_op'
	});
});

test('a batch is refused whole for an op the principal may not run, and says nothing of its kind', async () => {
	const [id] = await seed(1);
	for (const op of ['identity.get', 'identity.create'])
		expect(
			(await execute([{ op, each: [{ id }, { name: 'X' }] }], traveler)).results[0]
		).toMatchObject({ ok: false, error: 'forbidden' });
});

test('avenMAIA has the same execute, decided by the same authorize', async () => {
	const { maiaToolsFor } = await import('../api/ops/maia');
	const tool = maiaToolsFor({ name: 'Ada', role: 'admin' } as never).find(
		(t) => t.function.name === 'execute'
	);
	const item = (tool!.function.parameters as { properties: { calls: { items: unknown } } })
		.properties.calls.items as { properties: Record<string, unknown> };
	expect(Object.keys(item.properties).sort()).toEqual(['each', 'fields', 'input', 'op']);
	const her = { ...traveler, id: 'u-maia', name: 'avenMAIA', role: 'admin', liveRole: 'admin' };
	const maia = { ...her, agent: true, client: 'avenMAIA' };
	const ids = await seed(2);
	const read = await execute(
		[{ op: 'identity.get', each: ids.map((id) => ({ id })), fields: ['id'] }],
		maia
	);
	expect((read.results[0] as { result: unknown }).result).toEqual(ids.map((id) => ({ id })));
	// Her person may list members; her group may not, so neither may her batch.
	expect((await execute([{ op: 'members.list', each: [{}] }], maia)).results[0]).toMatchObject({
		ok: false,
		error: 'forbidden'
	});
	// Junk from a model is refused in the one shared place, not by a filter of hers.
	expect((await execute([{ op: 'identity.get', each: 'all' }], maia)).results[0]).toMatchObject({
		ok: false,
		error: 'bad_input: each is a list of inputs'
	});
});
