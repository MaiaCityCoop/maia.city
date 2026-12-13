// G (I-111) Brain engine bugs found by the mnemos comparison (compare-engine.md, "bugs in ours"),
// each pinned so it cannot come back: words inside paths and domains are searchable (B5);
// meaning indexing cannot stall on one long memory (B6); reflect keeps the agent's words (B8)
// and "no longer true" keeps the lessons it taught (B9); reading without a session still wakes
// a faded memory (B10) and never undoes a forget (B12); a journal entry keeps the model that
// wrote it (B11); brain.maintain waits for upkeep's lock (B13); the cue needs two uncommon words
// (B14); sentence windows never repeat a lone sentence (B15); a correction is tagged once (B16).
import { expect, test } from 'bun:test';

import { passages, PASSAGE } from '../api/brain/passages';
import { ada, useBrain } from '../test/helpers/brain';

const { provide, run, sql } = useBrain('engine-bugs');

const capture = async (text: string, extra: object = {}) =>
	(await run('brain.capture', { text, ...extra })).memory as string;
const ids = (r: { items: { id: string }[] }) => r.items.map((i) => i.id);

test('B5: words inside paths, file names and domains are found', async () => {
	const m = await capture('Ranking lives in api/brain/rank.ts and the board on maia.city');
	expect(ids(await run('brain.recall', { query: 'rank board maia' }))).toContain(m);
	expect(ids(await run('brain.recall', { query: 'brain city' }))).toContain(m);
});

test('B6: a memory too long for the budget never stalls the others', async () => {
	const long = Array.from({ length: 200 }, (_, i) => `Long sentence ${i} ${'z'.repeat(250)}.`);
	const big = await capture(long.join(' '));
	const small = [await capture('The kiln cools overnight'), await capture('Glaze dries by noon')];
	// Each batch takes 300 ms: the long memory alone needs ten of them, far beyond the budget.
	provide('embedder', {
		model: 'slow',
		embed: async (t) =>
			new Promise((ok) =>
				AbortSignal.timeout(300).addEventListener('abort', () => ok(t.map(() => [1, 0])))
			)
	});
	await run('brain.recall', { query: 'kiln', session: 's-b6' });
	const indexed = await sql(`SELECT DISTINCT item_id FROM brain_passage WHERE model = 'slow'`);
	const got = indexed.map((r: { item_id: string }) => r.item_id);
	expect(got).toEqual(expect.arrayContaining(small));
	expect(got).not.toContain(big);
	// Upkeep, with its larger budget, takes the long one whole.
	await run('brain.upkeep', { depth: 'deep' });
	const parts = await sql(`SELECT count(*)::int AS n FROM brain_passage WHERE item_id = $1`, [big]);
	expect(parts[0].n).toBe(passages(long.join(' ')).length);
	provide('embedder', null);
});

test("B8: reflect keeps the agent's words whatever the verdict", async () => {
	const m = await capture('Porcelain shrinks fourteen percent');
	for (const verdict of ['skip', 'unsure', 'still_true'])
		await run('brain.reflect', { target_id: m, text: `My words for ${verdict}`, verdict });
	const kept = await sql(
		`SELECT verdict, text FROM brain_reflection WHERE target_id = $1 ORDER BY at`,
		[m]
	);
	expect(kept.map((k: { text: string }) => k.text)).toEqual([
		'My words for skip',
		'My words for unsure',
		'My words for still_true'
	]);
});

test('B9: "no longer true" lets the memory go but keeps the lessons it taught', async () => {
	const m = await capture('Fire the kiln slowly in winter');
	const [lesson] = await sql(
		`INSERT INTO brain_memory (content, content_at_encoding, lesson, agent, person)
		 VALUES ('Patience in the cold', 'Patience in the cold', true, 'Claude Code', 'Ada') RETURNING id`
	);
	await sql(
		`INSERT INTO brain_link (source_id, target_id, relation, strength, formed_by)
		 VALUES ($1, $2, 'distilled_into', 0.9, 'test')`,
		[m, lesson.id]
	);
	await run('brain.reflect', { target_id: m, text: 'We fire fast now', verdict: 'no_longer_true' });
	const [gone] = await sql(`SELECT archive_reason FROM brain_memory WHERE id = $1`, [m]);
	const [kept] = await sql(`SELECT state FROM brain_memory WHERE id = $1`, [lesson.id]);
	expect(gone.archive_reason).toBe('let_go');
	expect(kept.state).toBe('active');
});

test('B10: without a session id, opening a faded memory still wakes it', async () => {
	const reader = { ...ada, session: undefined };
	const m = await capture('Wedge reclaimed clay for five minutes');
	await run('brain.get', { id: m }, reader);
	await sql(
		`UPDATE brain_memory SET state = 'archived', archive_reason = 'decay', archived_at = now()
		 WHERE id = $1`,
		[m]
	);
	await run('brain.get', { id: m }, reader);
	const [row] = await sql(`SELECT state, archive_reason FROM brain_memory WHERE id = $1`, [m]);
	expect(row).toEqual({ state: 'active', archive_reason: null });
});

test('B12: reinforcing never undoes a forget or a correction', async () => {
	const { reinforce } = await import('../api/ops/brain-store');
	const m = await capture('A pigment recipe we dropped');
	await run('brain.forget', { id: m });
	await reinforce((q, p) => sql(q, p as unknown[]) as never, 's-b12', [m]);
	const [row] = await sql(`SELECT state, archive_reason FROM brain_memory WHERE id = $1`, [m]);
	expect(row).toEqual({ state: 'archived', archive_reason: 'forgotten' });
});

test('B11: a journal entry keeps the model that wrote it', async () => {
	await run('brain.journal', {
		text: 'First light in the studio',
		session: 's-b11',
		signed_as: 'opus-4'
	});
	await run('brain.introduce', { agent_model: 'sonnet-5', session: 's-b11' });
	const { entries } = await run('brain.journal', { session: 's-b11' });
	const mine = entries.find((e: { text: string }) => e.text === 'First light in the studio');
	expect(mine.model).toBe('opus-4');
});

// PGlite runs one backend, so two connections cannot contend for an advisory lock here: the gate
// pins that brain.maintain goes through upkeep's locked path instead of running decay itself.
test('B13: brain.maintain runs through upkeep and its lock, never decay alone', async () => {
	const src = await Bun.file(new URL('../api/ops/brain-life.ts', import.meta.url)).text();
	const maintain = src.slice(
		src.indexOf("name: 'brain.maintain'"),
		src.indexOf("name: 'brain.believe'")
	);
	expect(maintain).toMatch(/\bupkeep\(ctx/);
	expect(maintain).not.toMatch(/decayPass\(/);
	const out = await run('brain.maintain', {});
	expect(out).toMatchObject({ ran: 'shallow' });
});

test('B14: the cue needs two uncommon words, not just two words', async () => {
	for (let i = 0; i < 110; i++)
		await run(
			'brain.capture',
			{ text: `Studio notes batch ${i}` },
			{ ...ada, id: `u-b14-${i % 3}` }
		);
	const { items } = await run('brain.cue', {
		session: 's-b14',
		project: 'clay',
		prompt: 'please read the studio notes about glazing'
	});
	expect(items.filter((x: { text: string }) => x.text.startsWith('Studio notes batch'))).toEqual(
		[]
	);
});

test('B15: sentence windows never repeat a sentence that stands alone', () => {
	const a = 'a'.repeat(140) + '.';
	const b = 'b'.repeat(140) + '.';
	const c = 'c'.repeat(200) + '.';
	const windows = passages(`${a} ${b} ${c}`)
		.filter((p) => p.part > 0 && p.part !== PASSAGE.lesson)
		.map((p) => p.text);
	expect(windows).toEqual([`${a} ${b}`, c]);
});

test('B16: a memory corrected twice carries the correction tag once', async () => {
	const m = await capture('The shop opens at nine');
	const one = await run('brain.correct', { id: m, text: 'The shop opens at ten' });
	const two = await run('brain.correct', { id: one.memory, text: 'The shop opens at eleven' });
	const [row] = await sql(`SELECT tags FROM brain_memory WHERE id = $1`, [two.memory]);
	expect(row.tags.filter((t: string) => t === 'correction')).toEqual(['correction']);
});
