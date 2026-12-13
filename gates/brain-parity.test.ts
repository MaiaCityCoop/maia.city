// G (I-112) Brain parity: what mnemos-mcp does that ours was missing (compare-engine.md).
// The memory asks: a faded memory with nothing written about it asks what it taught (or, for a
// fact, whether it still holds), a new one asks what it changed, and an old belief asks to be
// held again; the wake shows one question, and the answer's words are kept on it whatever the
// verdict. Recall also finds handoffs and journal entries. Links form at capture and, at
// upkeep, by meaning. A handoff can be removed and a belief corrected. The opt-in jobs run
// in a dedicated Claude session (the Dreamer), never on the server: it only reads their material.
import { expect, test } from 'bun:test';
import type { Memory } from '../api/brain/types';
import { ada, days, useBrain } from '../test/helpers/brain';

const { provide, run, sql } = useBrain('parity');
const person = { ...ada, id: 'u-sam', name: 'Sam', agent: false, client: null, session: null };
const row = async (id: string): Promise<Memory> =>
	(await sql('SELECT * FROM brain_memory WHERE id = $1', [id]))[0];
const asks = (target: string) =>
	sql('SELECT kind, answered_at, verdict, answer FROM brain_question WHERE target_id = $1', [
		target
	]);

/** A memory faded below the teaching line four lived days ago, with nothing written about it. */
async function faded(text: string, kind?: string) {
	const c = await run('brain.capture', { text, ...(kind ? { kind } : {}) });
	const then = new Date(Date.now() - 4 * 86_400_000).toISOString();
	await sql(
		`UPDATE brain_memory SET created_at = $2, last_accessed = $2, accessibility = 0.1 WHERE id = $1`,
		[c.memory, then]
	);
	for (const d of days(4))
		await sql('INSERT INTO brain_lived_day (day) VALUES ($1) ON CONFLICT DO NOTHING', [d]);
	return c.memory as string;
}

test('the memory asks, the wake shows one question, and the answer keeps its words', async () => {
	const lesson = await faded('Fired the big kiln with damp shelves', 'episodic');
	const fact = await faded('The studio key hangs by the door', 'semantic');
	const fresh = (await run('brain.capture', { text: 'Bought a new banding wheel' })).memory;
	const belief = (await run('brain.believe', { content: 'Slow firing pays', verdict: 'hold' }))
		.belief;
	await sql(`UPDATE brain_belief SET last_challenged = now() - interval '40 days' WHERE id = $1`, [
		belief
	]);
	for (const d of days(40))
		await sql('INSERT INTO brain_lived_day (day) VALUES ($1) ON CONFLICT DO NOTHING', [d]);
	await run('brain.upkeep', { depth: 'deep' });
	expect((await asks(lesson)).map((a) => a.kind)).toEqual(['lesson']);
	expect((await asks(fact)).map((a) => a.kind)).toEqual(['fact']);
	expect((await asks(fresh)).map((a) => a.kind)).toEqual(['impact']);
	expect((await asks(belief)).map((a) => a.kind)).toEqual(['reaffirm']);
	// A second cycle asks nothing twice.
	await run('brain.upkeep', { depth: 'deep' });
	const open = await sql('SELECT count(*)::int AS n FROM brain_question WHERE answered_at IS NULL');
	expect(open[0].n).toBe(4);

	const wake = await run('brain.wake', { session: 's-ada', project: 'maia.city' });
	expect(wake.question).toMatchObject({ kind: expect.any(String), id: expect.any(String) });
	expect(wake.question.text.length).toBeGreaterThan(0);

	// A lesson answer sets the impact in the agent's words and closes the question.
	await run('brain.reflect', {
		target_id: lesson,
		text: 'Dry the shelves first.',
		verdict: 'answer'
	});
	expect((await row(lesson)).impact).toBe('Dry the shelves first.');
	expect(await asks(lesson)).toMatchObject([
		{ verdict: 'answer', answer: 'Dry the shelves first.' }
	]);
	// "unsure" changes nothing, yet the words are kept on the question.
	await run('brain.reflect', {
		target_id: fact,
		text: 'I have not checked lately',
		verdict: 'unsure'
	});
	expect(await asks(fact)).toMatchObject([
		{ verdict: 'unsure', answer: 'I have not checked lately' }
	]);
	// Words without a verdict on a belief keep the question open and keep the words.
	await run('brain.reflect', { target_id: belief, text: 'Mostly, I think' });
	const [b] = await asks(belief);
	expect(b.answered_at).toBeNull();
	expect(b.answer).toBe('Mostly, I think');
});

test('no_longer_true lets the memory go and keeps the lessons it taught', async () => {
	const m = await faded('Glaze A cures at cone 6');
	await run('brain.reflect', { target_id: m, text: 'Ramp to cone 6 slowly.', verdict: 'answer' });
	await run('brain.upkeep', { depth: 'shallow' });
	const [{ target_id: lesson }] = await sql(
		`SELECT target_id FROM brain_link WHERE source_id = $1 AND relation = 'distilled_into'`,
		[m]
	);
	await run('brain.reflect', {
		target_id: m,
		text: 'We changed the glaze',
		verdict: 'no_longer_true'
	});
	// Let go, not forgotten (I-110): out of recall, what it taught stays.
	expect(await row(m)).toMatchObject({ state: 'archived', archive_reason: 'let_go' });
	expect((await run('brain.get', { id: lesson })).content).toBe('Ramp to cone 6 slowly.');
});

test('recall finds handoffs and journal entries by their words; a removed handoff is gone', async () => {
	const h = await run('brain.handoff', {
		project: 'kiln',
		text: 'Left the porcelain bisque cooling'
	});
	await run('brain.journal', { text: 'The porcelain bisque came out flawless today' });
	const found = await run('brain.recall', { query: 'porcelain bisque', limit: 16 });
	expect(found.handoffs.map((x: { id: string }) => x.id)).toEqual([h.handoff]);
	expect(found.journal.length).toBe(1);
	await run('brain.handoff_remove', { id: h.handoff });
	const again = await run('brain.recall', { query: 'porcelain bisque', limit: 16 });
	expect(again.handoffs).toEqual([]);
	const wake = await run('brain.wake', { session: 's-ada', project: 'kiln' });
	expect(wake.handoff).toBeNull();
});

test('a belief is corrected into a new one; the old is retired and names its successor', async () => {
	const old = (await run('brain.believe', { content: 'Cone 10 for everything', verdict: 'hold' }))
		.belief;
	const fixed = await run('brain.belief_correct', {
		belief: old,
		content: 'Cone 6 for most work',
		reason: 'Saves power'
	});
	const rows = await sql('SELECT id, status, confidence, superseded_by, content FROM brain_belief');
	const o = rows.find((r) => r.id === old);
	const n = rows.find((r) => r.id === fixed.belief);
	expect(o).toMatchObject({
		status: 'retired',
		superseded_by: fixed.belief,
		content: 'Cone 10 for everything'
	});
	expect(n).toMatchObject({ status: 'active', content: 'Cone 6 for most work' });
	expect(Number(n.confidence)).toBe(0.4);
});

test('links form at capture by shared words, and at upkeep by meaning', async () => {
	const a = (await run('brain.capture', { text: 'Shino glaze traps carbon in reduction' })).memory;
	const b = (await run('brain.capture', { text: 'Carbon trapping shino needs early reduction' }))
		.memory;
	const atCapture = await sql(
		`SELECT formed_by FROM brain_link WHERE (source_id = $1 AND target_id = $2)
		 OR (source_id = $2 AND target_id = $1)`,
		[a, b]
	);
	expect(atCapture).toEqual([{ formed_by: 'encoding' }]);

	const topic = (t: string) =>
		/kiln|furnace/i.test(t) ? [1, 0, 0] : /tea|cup/i.test(t) ? [0, 1, 0] : [0, 0, 1];
	provide('embedder', { model: 'fake', embed: async (ts) => ts.map(topic) });
	const k = (await run('brain.capture', { text: 'Kiln elements glow orange' })).memory;
	const f = (await run('brain.capture', { text: 'The furnace roared all night' })).memory;
	await run('brain.upkeep', { depth: 'deep' });
	const byMeaning = await sql(
		`SELECT relation FROM brain_link WHERE (source_id = $1 AND target_id = $2)
		 OR (source_id = $2 AND target_id = $1)`,
		[k, f]
	);
	expect(byMeaning).toEqual([{ relation: 'co_activated' }]);
	provide('embedder', null);
});

test('the server calls no model for the jobs; the Dreamer reads their material', async () => {
	let calls = 0;
	provide('ai', {
		chat: async () => {
			calls++;
			return { verified: true, message: { role: 'assistant', content: 'Done.' } };
		}
	});
	// v2 (I-123): dreaming is always on; own_hour is still a person's switch.
	const off = await run('brain.dream_material', { job: 'own_hour' });
	expect(off.enabled).toBe(false);
	await run('brain.job_set', { job: 'own_hour', enabled: true, spend_limit_cents: 100 }, person);
	await sql(`UPDATE brain_cycle SET at = at - interval '1 day'`);
	const r = await run('brain.upkeep', { depth: 'deep' });
	expect(r.jobs_ran).toEqual([]);
	expect(calls).toBe(0);
	// Switched on, the job is the Dreamer's: it reads the material and acts through brain ops.
	expect((await run('brain.dream_material', { job: 'own_hour' })).enabled).toBe(true);
	const on = await run('brain.dream_material', { job: 'dream' });
	expect(on.enabled).toBe(true);
	expect(Object.keys(on.material).sort()).toEqual(['beliefs', 'changes', 'fading', 'questions']);
	const day = await run('brain.dream_material', { job: 'days_work' });
	expect(Object.keys(day.material)).toEqual(['today']);
	await run('brain.job_set', { job: 'own_hour', enabled: false, spend_limit_cents: 0 }, person);
});

test('tool texts promise only what is here', async () => {
	const { catalog } = await import('../api/ops');
	const said = new Map(catalog('brain.').map((o) => [o.name, o.description]));
	expect(said.get('brain.recall')).not.toContain('by words only');
	expect(said.get('brain.recall')).toContain('handoffs');
	expect(said.get('brain.reflect')).toContain('kept');
	expect(said.has('brain.handoff_remove')).toBe(true);
	expect(said.has('brain.belief_correct')).toBe(true);
});
