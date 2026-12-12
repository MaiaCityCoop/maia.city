// G (I-289) The fence's check and the edit it lets through are one step: no claim lands between.
// Found while modelling claims for I-210: fence() read the claim, then the op wrote, as separate
// statements on the pool. A session could pass the fence on a free intent, another session claim it,
// and the first session's edit then land under the new holder's lease, which I-201 promises cannot
// happen (models/Claims.tla, NoForeignEdit). Now the check, the lease renewal and the edit commit in
// one transaction that holds the intent's claim lock shared, and intent.claim takes it exclusively:
// a claim that comes while an edit is under way waits until the edit has committed.
//
// The race is forced, not hoped for: the database adapter is wrapped so that right after the fence's
// read (marked /* fence */) another session claims the same intent and is given time to commit.
import { expect, test } from 'bun:test';
import type { Database } from '../api/adapters/types';
import { ada, bob, useBrain } from '../test/helpers/brain';

const { run, sql } = useBrain('fence-atomic');

/** Runs fn with a database whose fence read, the first time it runs, lets `between` run first. */
async function race<T>(between: () => Promise<unknown>, fn: () => Promise<T>) {
	const runtime = (await import('../api/adapters')).getAdapters();
	const real = runtime.db;
	let armed = true;
	let racer: Promise<unknown> | null = null;
	const hook = async (text: unknown) => {
		if (!armed || typeof text !== 'string' || !text.includes('/* fence */')) return;
		armed = false;
		racer = between().catch((e: Error) => e);
		// Long enough for a claim that is not held back to commit.
		await Promise.race([racer, new Promise((r) => setTimeout(r, 400))]);
	};
	const hooked =
		(query: Database['query']): Database['query'] =>
		async (text, params) => {
			const rows = await query(text, params);
			await hook(text);
			return rows as never;
		};
	const db: Database = {
		pool: real.pool,
		query: hooked(real.query),
		transaction: (f) => real.transaction((t) => f({ query: hooked(t.query) }))
	};
	runtime.db = db;
	try {
		const out = await fn().catch((e: Error) => e);
		expect(armed).toBe(false); // the fence ran, and the claim was sent between
		return { out, claimed: await racer };
	} finally {
		runtime.db = real;
	}
}

/** What the model forbids: an edit by Ada committed after Bob's claim of the intent. */
async function foreignEdits(id: string, title: string) {
	return sql(
		`SELECT t.title FROM trace t JOIN claim c ON c.intent_id = $1
		 WHERE t.title = $2 AND t.at > c.claimed_at AND c.holder = $3`,
		[id, title, bob.session]
	);
}

const EDITS: [string, (id: string) => [string, object]][] = [
	['trace.append', (id) => ['trace.append', { intent: id, kind: 'note', title: 'edit by Ada' }]],
	['intent.update', (id) => ['intent.update', { intent: id, research: 'edit by Ada' }]],
	['todo.add', (id) => ['todo.add', { intent: id, title: 'edit by Ada' }]]
];

for (const [name, edit] of EDITS)
	test(`${name}: a claim cannot slip between the fence and the edit`, async () => {
		const i = await run('intent.create', { title: `Fenced ${name}` });
		const [op, input] = edit(i.id);
		const { out, claimed } = await race(
			() => run('intent.claim', { intent: i.id }, bob),
			() => run(op, input, ada)
		);
		// Bob's claim still lands once the edit has committed (or it was refused, if it came first).
		expect(claimed).not.toBeInstanceOf(Error);
		expect(out instanceof Error ? out.message : 'ok').toMatch(/^(ok|claimed)/);
		const [c] = await sql('SELECT holder, claimed_at FROM claim WHERE intent_id = $1', [i.id]);
		expect(c.holder).toBe(bob.session);
		// Nothing of Ada's lands after Bob's claim began.
		if (name === 'trace.append') expect(await foreignEdits(i.id, 'edit by Ada')).toEqual([]);
		if (name === 'intent.update') {
			const [row] = await sql('SELECT updated_at FROM intent WHERE id = $1', [i.id]);
			expect(new Date(row.updated_at) <= new Date(c.claimed_at)).toBe(true);
		}
		if (name === 'todo.add') {
			const late = await sql(
				`SELECT 1 FROM todo t JOIN ref r ON r.to_id = t.id AND r.rel = 'todo' AND r.from_id = $1
				 WHERE t.created_at > $2`,
				[i.id, c.claimed_at]
			);
			expect(late).toEqual([]);
		}
	});

test('the fence refuses to run outside the edit it guards', async () => {
	const { fence } = await import('../api/ops/intent-edit');
	const { contextFor } = await import('../api/ops');
	const i = await run('intent.create', { title: 'Fenced outside a transaction' });
	await expect(fence(contextFor(ada as never), [i.id])).rejects.toThrow(/transaction/);
});
