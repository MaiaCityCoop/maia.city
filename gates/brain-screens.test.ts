// G (I-114) The Brain view's other screens. The log shows, newest first, every memory and lesson
// kept, journal entry, note, handoff, belief and upkeep cycle, grouped by day; questions lists an
// agent's questions, open ones first, each with the answer once given; hours lists the upkeep
// cycles under a line saying when it last ran and whether it is overdue; settings shows the opt-in
// jobs and checks, read only. "Waiting on you" counts only an agent's unanswered questions, the
// handoff count matches its list, the journal shows its mood, and the view refreshes itself. None
// of it writes, and none of it takes input. v2 (I-145): the screens are rooms of the notebook's rail.
import { poll } from '../src/lib/poll';
import { expect, test, vi } from 'bun:test';
import { readFileSync } from 'node:fs';
import { ada, useBrain } from '../test/helpers/brain';
import * as b from '../src/lib/brain';

const { run, sql } = useBrain('screens');
const person = { ...ada, id: 'u-sam', name: 'Sam', agent: false, client: undefined };

test('the lists behind the screens, and the counts that match them', async () => {
	const asked = await run('brain.mail', { kind: 'question', text: 'Ship it today?' });
	await run('brain.mail', { kind: 'question', text: 'Who owns the train?' });
	await run('brain.mail', { kind: 'noticed', text: 'The tests got faster.' });
	await run('brain.mail', { text: 'Yes, today.', in_reply_to: asked.mail }, person);
	await run('brain.handoff', { project: 'maia', text: 'First plan.' });
	await run('brain.handoff', { project: 'maia', text: 'Second plan.' });
	await run('brain.capture', { text: 'Small steps ship' });
	await run('brain.journal', { text: 'A quiet day.', mood: 'calm' });
	await sql(
		`INSERT INTO brain_cycle (at, stats) VALUES (now(), '{"decay":{"changed":2},"linked":1}')`
	);
	await sql('DELETE FROM brain_lived_day');

	const s = await run('brain.summary', {}, person);
	expect(s.notes.waiting).toBe(1);
	expect([s.questions, s.hours]).toEqual([2, 1]);
	const handoffs = (await run('brain.list', { kind: 'handoffs' }, person)).items;
	expect(handoffs.map((h: { text: string }) => h.text)).toEqual(['Second plan.']);
	expect(s.handoffs).toBe(handoffs.length);

	const questions = (await run('brain.list', { kind: 'questions' }, person)).items as b.Question[];
	expect(questions.map((q) => [q.text, q.answer])).toEqual([
		['Who owns the train?', null],
		['Ship it today?', 'Yes, today.']
	]);
	const log = (await run('brain.list', { kind: 'log' }, person)).items as b.LogEvent[];
	expect(new Set(log.map((e) => e.kind))).toEqual(
		new Set(['upkeep', 'journal', 'memory', 'handoff', 'note'])
	);
	const times = log.map((e) => new Date(e.at).getTime());
	expect(times).toEqual([...times].sort((x, y) => y - x));
	const hours = (await run('brain.list', { kind: 'hours' }, person)).items as b.Cycle[];
	expect(hours.map((c) => c.stats)).toEqual([{ decay: { changed: 2 }, linked: 1 }]);
	const journal = (await run('brain.list', { kind: 'journal' }, person)).items;
	expect(journal[0].mood).toBe('calm');
	expect(await sql('SELECT * FROM brain_lived_day')).toEqual([]);
});

test('each screen becomes rows: the log by day, questions waiting, hours with their state', () => {
	const ev = (at: string, kind: string, text: string): b.LogEvent => ({
		at,
		kind,
		id: at + kind,
		text,
		agent: 'Claude Code',
		person: 'Ada'
	});
	const rows = b.rowsOf(
		'log',
		[
			ev('2026-12-08T09:00:00Z', 'memory', 'Small steps ship'),
			ev('2026-12-08T08:00:00Z', 'upkeep', '{"decay":{"changed":2},"linked":0}'),
			ev('2026-12-07T20:00:00Z', 'journal', 'A quiet day.')
		],
		null,
		[]
	);
	expect(rows.map((r) => [r.head ?? false, r.text])).toEqual([
		[true, '2026-12-08'],
		[false, 'Small steps ship'],
		[false, 'changed 2'],
		[true, '2026-12-07'],
		[false, 'A quiet day.']
	]);
	expect(rows[1].open).toBe('2026-12-08T09:00:00Zmemory');
	const q = b.rowsOf(
		'questions',
		[{ id: 'q', text: 'Ship?', answer: null, agent: 'Claude Code', created_at: '2026-12-08' }],
		null,
		[]
	);
	expect(q[0].waiting).toBe(true);
	const now = Date.parse('2026-12-08T20:00:00Z');
	expect(b.nextUpkeep('2026-12-08T10:00:00Z', now)).toEqual({
		due: '2026-12-08T14:00:00.000Z',
		overdue: true
	});
	const jobs = [{ job: 'own_hour', enabled: true, spend_limit_cents: 1250, spent_cents: 40 }];
	expect(b.rowsOf('settings', [], null, jobs)[0].text).toBe('on · limit 12.50 · spent 0.40');
	expect(b.readBrainRoute('?k=hours').kind).toBe('hours');
});

test('the screens read only, take no input, and the view shows mood and refreshes itself', () => {
	const screens = readFileSync('src/lib/BrainScreens.svelte', 'utf8');
	const called = [...screens.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)].map((m) => m[1]);
	expect(new Set(called)).toEqual(new Set(['brain.checks', 'brain.jobs', 'brain.list']));
	expect(screens).not.toMatch(/<(input|textarea|select)\b|contenteditable/);
	const view = readFileSync('src/lib/BrainView.svelte', 'utf8');
	// I-196: the rooms are the shell's left aside, one AsideNav row each.
	expect(view).toMatch(/items=\{b\.ROOMS\.map\(/);
	expect(view).toMatch(/x\.mood/);
	expect(view).toMatch(/visibleInterval\(\(\) => \{\s*if \(!paged\) tick\+\+;\s*\}, 20_000\)/);
	expect(readFileSync('src/lib/data.svelte.ts', 'utf8')).toContain(
		'$effect(() => poll(refresh, every))'
	);
});

test('the 20 second refresh pauses in hidden tabs, catches up on return and stops on disposal', () => {
	const tab = Object.assign(new EventTarget(), { hidden: false });
	let ticks = 0;
	vi.useFakeTimers();
	try {
		const stop = poll(() => ticks++, 20_000, tab);
		vi.advanceTimersByTime(19_999);
		expect(ticks).toBe(0);
		vi.advanceTimersByTime(1);
		expect(ticks).toBe(1);
		tab.hidden = true;
		tab.dispatchEvent(new Event('visibilitychange'));
		vi.advanceTimersByTime(40_000);
		expect(ticks).toBe(1);
		tab.hidden = false;
		tab.dispatchEvent(new Event('visibilitychange'));
		expect(ticks).toBe(2);
		stop();
		tab.dispatchEvent(new Event('visibilitychange'));
		vi.advanceTimersByTime(20_000);
		expect(ticks).toBe(2);
	} finally {
		vi.useRealTimers();
	}
});
