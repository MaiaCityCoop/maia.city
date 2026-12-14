// I-473: an actor's tick that stays due is named by the watch, from the inbox alone.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { overdueTicks, signalsOf, TICK_LATE_MS, type Tick, type WatchFacts } from '../api/watch';

const { sql, ctx } = useLocal('gate-overdue-ticks');
const MIN = 60_000;
const now = Date.parse('2026-12-14T12:00:00Z');
const facts = (ticks: Tick[] | null | undefined): WatchFacts => ({
	now,
	prs: [],
	lost_claims: [],
	outbox: [],
	ceilings: [],
	ticks,
	quality: {
		failed: null,
		conflicts: null,
		expired: null,
		missing: null,
		before: { failed: null, conflicts: null, expired: null }
	}
});
const signal = (ticks: Tick[] | null | undefined) =>
	signalsOf(facts(ticks)).find((s) => s.name === 'ticks_overdue')!;
const tick = (t: Partial<Tick>): Tick => ({
	kind: 'billing',
	every_s: 3600,
	last_ok: null,
	first: null,
	error: null,
	...t
});

test('a tick is overdue when its work is TICK_LATE_MS past every_s after its last good one', () => {
	const due = now - TICK_LATE_MS;
	// Exactly at the limit: still in time. One minute later: overdue.
	expect(overdueTicks([tick({ last_ok: due - 3600_000 })], now)).toEqual([]);
	const late = tick({ last_ok: due - 3600_000 - MIN, first: now - 9 * 3600_000, error: 'refused' });
	expect(overdueTicks([late], now)).toEqual([late]);
	// A dead tick moved the pending one an hour on: the last good one still says it is late.
	const s = signal([late, tick({ kind: 'brain', every_s: 4 * 3600, last_ok: now - 3600_000 })]);
	expect(s).toMatchObject({ value: 1, crossed: true });
	expect(s.evidence).toBe('billing due since 2026-12-14 11:29 UTC, last error: refused');
});

test('a kind never handled well is late from its first tick; none kept is not late', () => {
	// Its ticks die and the next one waits every_s: the first one still says since when.
	const never = tick({ kind: 'thumbnails', first: now - TICK_LATE_MS - MIN });
	expect(signal([never, tick({ kind: 'brain' })])).toMatchObject({
		value: 1,
		crossed: true,
		evidence: 'thumbnails due since 2026-12-14 11:29 UTC, never handled'
	});
	expect(signal([tick({ first: now - MIN })])).toMatchObject({
		value: 0,
		crossed: false,
		evidence: 'none'
	});
	// An inbox that cannot be read is unknown, never healthy.
	for (const t of [null, undefined])
		expect(signal(t)).toMatchObject({ value: null, crossed: false, evidence: 'unknown' });
});

test('the watch reads each ticking kind from the actor inbox', async () => {
	await import('../api/ops/actors');
	const { tickFacts } = await import('../api/ops/actor-ticks');
	const put = (kind: string, ago_min: number, handled: boolean, error: string | null) =>
		sql(
			`INSERT INTO actor_message (kind, key, type, deliver_at, handled_at, error)
			 VALUES ($1, 'main', 'tick', now() - make_interval(mins => $2),
			         CASE WHEN $3 THEN now() - make_interval(mins => $2) END, $4)`,
			[kind, ago_min, handled, error]
		);
	await put('billing', 200, true, null);
	await put('billing', 120, true, 'dead: refused');
	await put('billing', 10, false, null);
	await put('brain', 30, true, null);
	await put('brain', -200, false, null);
	await put('rule-evals', 300, true, 'dead: boom');
	await put('rule-evals', -60, false, null);
	const at = Date.now();
	const ticks = await tickFacts(ctx);
	const by = Object.fromEntries(ticks.map((t) => [t.kind, t]));
	expect(Object.keys(by).sort()).toEqual(['billing', 'brain', 'rule-evals', 'thumbnails']);
	expect(by.billing.every_s).toBe(3600);
	expect(Math.round((at - by.billing.last_ok!) / MIN)).toBe(200);
	expect(Math.round((at - by.billing.first!) / MIN)).toBe(200);
	// The dead tick's error stays named although a fresh tick waits after it.
	expect(by.billing.error).toBe('dead: refused');
	expect(by.brain.error).toBeNull();
	expect(by['rule-evals']).toMatchObject({ last_ok: null, error: 'dead: boom' });
	expect(Math.round((at - by['rule-evals'].first!) / MIN)).toBe(300);
	expect(by.thumbnails).toMatchObject({ last_ok: null, first: null, error: null });
	const late = overdueTicks(ticks, at);
	expect(late.map((t) => t.kind)).toEqual(['rule-evals', 'billing']);

	const { watch } = await import('../api/ops/watch');
	const reading = async () =>
		(await sql("SELECT value, evidence FROM watch_signal WHERE name = 'ticks_overdue'"))[0] as {
			value: number | null;
			evidence: string;
		};
	await watch(ctx, at);
	const row = await reading();
	expect(row.value).toBe(2);
	expect(row.evidence).toStartWith('rule-evals due since');
	expect(row.evidence).toContain('never handled, last error: dead: boom');
	expect(row.evidence).toContain('last error: dead: refused');

	// An inbox that cannot be read leaves the signal unknown; the other signals are still measured.
	await sql('ALTER TABLE actor_message RENAME TO actor_message_away');
	try {
		await watch(ctx, at + MIN);
	} finally {
		await sql('ALTER TABLE actor_message_away RENAME TO actor_message');
	}
	expect(await reading()).toMatchObject({ value: null, evidence: 'unknown' });
	const [{ n }] = (await sql(
		'SELECT count(*)::int AS n FROM watch_signal WHERE measured_at = (SELECT max(measured_at) FROM watch_signal)'
	)) as { n: number }[];
	expect(n).toBeGreaterThan(5);
});
