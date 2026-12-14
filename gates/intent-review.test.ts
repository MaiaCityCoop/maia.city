// G (I-486) The intent page shows its review, and a card says Conflict only when live found one.
// Samuel, 2026-12-14: 'why dont we have insight into the actual review repair state progressing in
// our ui?' I-478 had one precise finding and a running repair; its page said only 'changes asked,
// round 1 of 3'. And I-473 showed a red Conflict that was GitHub's word about main after a squash,
// while its branch merged cleanly with the verified base.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import type { PrFacts } from '../api/shared';
import { nextStep, type ReviewFacts } from '../api/shared/review';

const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const dir = mkdtempSync(join(root, 'node_modules/.cache-intent-review-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const built = await Bun.build({
	entrypoints: [join(root, 'src/lib/IntentReview.svelte')],
	outdir: dir,
	target: 'bun',
	external: ['svelte', 'svelte/*'],
	plugins: [
		{
			name: 'svelte',
			setup(b) {
				b.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({
					contents: compile(readFileSync(path, 'utf8'), { generate: 'server', filename: path }).js
						.code,
					loader: 'js'
				}));
			}
		}
	]
});
const IntentReview = (await import(built.outputs[0].path)).default;

const now = Date.parse('2026-12-14T21:00:00Z');
const at = (min: number) => new Date(now - min * 60_000).toISOString();
const head1 = 'a'.repeat(40);
const head2 = 'b'.repeat(40);
const rec = (id: string, title: string, min: number, data: unknown = null, more = {}) => ({
	id,
	title,
	summary: '',
	outcome: 'ok',
	at: at(min),
	data,
	...more
});
const finding = 'G-12 fails: <b>the badge</b> stays red when the base is clean.';
/** Newest first, as intent.get answers. */
const inRepair = [
	rec('s2', 'Repaired: prStatus reads revision_state', 5),
	rec('s1', 'Test written for the finding', 12),
	// A verdict counts only for its own READY: this one names another.
	rec('f', 'Review 1: ready at aaaaaaaa', 8, { fact: 'review', of: 'other', verdict: 'ready' }),
	rec(
		'v1',
		'Review 1: changes asked at aaaaaaaa',
		20,
		{
			fact: 'review',
			of: 'r1',
			head: head1,
			verdict: 'findings',
			round: 1,
			by: 'reviewer'
		},
		{ summary: finding, outcome: 'fail' }
	),
	rec('r1', `READY ${head1} first`, 40, { fact: 'ready', head: head1, round: 1 })
];
// A sentence is no fact: only live writes data. It stands after the findings verdict, where a
// roundsOf that read titles would take it as the round's new verdict and end the repair.
inRepair.splice(3, 0, rec('x', 'Review 1: ready at aaaaaaaa', 15));
const { roundsOf } = await import('../src/lib/review-rounds');
const html = (props: object) => render(IntentReview, { props: { now, ...props } }).body;

test('an intent in repair shows the round, who acts, the finding and the newest repair steps', () => {
	const page = html({
		review: {
			step: 'changes',
			says: 'changes asked: its builder repairs',
			on: 'agent',
			round: 1,
			findings: finding
		},
		trace: inRepair
	});
	expect(page).toContain('Review · round 1');
	expect(page).toContain('changes asked: its builder repairs');
	expect(page).toContain('The builder acts');
	// Since the verdict: when the builder's turn began, not its newest record.
	expect(page).toContain('since 20m');
	expect(page).toContain('Repaired: prStatus reads revision_state');
	expect(page).toContain('Test written for the finding');
	expect(page.indexOf('Repaired')).toBeLessThan(page.indexOf('Test written'));
	// The forged sentence is shown as a step of the repair, never as a verdict.
	const rounds = roundsOf(inRepair);
	expect(rounds).toHaveLength(1);
	expect(rounds[0].verdict?.result).toBe('findings');
	expect(rounds[0].steps.map((s) => s.id)).toEqual(['s2', 's1', 'f', 'x']);
	expect(page).not.toContain('What the reviewer said');
	// The finding is text: what an agent wrote never becomes markup.
	expect(page).toContain('&lt;b>the badge&lt;/b>');
	expect(page).not.toContain('<b>the badge</b>');
	expect(read('src/lib/IntentReview.svelte')).not.toContain('{@html');
});

test("during the review step no role is guessed: live's own words name who acts", () => {
	// Both answers are nextStep's own, step 'review' with on 'agent': once the reviewer works, once
	// the builder must say READY again because the pull request is gone.
	const t = Date.parse('2026-12-14T21:00:00Z');
	const iso = (min: number) => new Date(t - min * 60_000).toISOString();
	const facts = {
		intent_id: 'i',
		intent: 'I-1',
		ready: 'r1',
		head: head1,
		round: 1,
		ready_at: iso(30),
		ended: false,
		verdict: null,
		reviewer: null,
		back: null,
		decided: null,
		hold: null,
		marks: { voided: false, reopened: false, submitted: false },
		question: null,
		todos: 0,
		claimed_until: iso(-10),
		brake: false,
		refused: null,
		pr: { head: head1, base: 'main', draft: false, changes_requested: false, queued: false }
	} as unknown as ReviewFacts;
	const reviewer = { error: null, sent_at: iso(5), asked_at: iso(5), at: iso(5) };
	const cases = [
		nextStep({ ...facts, reviewer } as ReviewFacts, {}, t),
		nextStep({ ...facts, pr: null }, {}, t)
	];
	const ready = inRepair.at(-1);
	for (const n of cases) {
		expect([n.step, n.on]).toEqual(['review', 'agent']);
		const page = html({ review: { ...n, head: head1, round: 1, findings: null }, trace: [ready] });
		expect(page).toContain(n.says);
		expect(page).not.toMatch(/The (builder|reviewer) acts/);
	}
	expect(cases[0].says).toContain('reviews it');
	expect(cases[1].says).toContain('READY again');
	const review = (step: string, on: string) => ({
		step,
		says: 'x',
		on,
		head: head1,
		round: 1,
		findings: null
	});
	for (const step of ['changes', 'approved'])
		expect(html({ review: review(step, 'agent'), trace: [ready] })).toContain('The builder acts');
	expect(html({ review: review('review', 'live'), trace: [ready] })).toContain('Live acts');
});

test('a long finding is folded, its first line showing', () => {
	const long = `First line of the finding\n${'detail '.repeat(100)}`;
	const page = html({
		review: { says: 'changes asked', on: 'agent', round: 1, findings: long },
		trace: inRepair
	});
	expect(page).toMatch(/<details[^>]*>\s*<summary[^>]*>First line of the finding<\/summary>/);
	expect(page).toContain('detail detail');
});

test('a submitted intent, no longer in review, still shows what each round said', () => {
	const trace = [
		rec(
			'v2',
			'Review 2: ready at bbbbbbbb',
			1,
			{
				fact: 'review',
				of: 'r2',
				head: head2,
				verdict: 'ready',
				round: 2,
				by: 'reviewer'
			},
			{ summary: 'Tried the badge with a clean base: no conflict.' }
		),
		rec('r2', `READY ${head2} repaired`, 3, { fact: 'ready', head: head2, round: 2 }),
		...inRepair
	];
	const page = html({ review: null, trace });
	expect(page).toContain('Review · round 2');
	expect(page).toContain('ready at bbbbbbbb');
	expect(page).toMatch(
		/<details[^>]*>\s*<summary[^>]*>\s*Round 1: changes asked at aaaaaaaa, by the reviewer/
	);
	expect(page).toContain('&lt;b>the badge&lt;/b>');
	// Nothing before READY: no section.
	expect(html({ review: null, trace: [rec('n', 'Claimed', 1)] })).not.toContain('Review');
});

test('a review outside the trace window still shows its step, round and finding', () => {
	const page = html({
		review: { says: 'changes asked', on: 'agent', head: head1, round: 2, findings: 'the finding' },
		trace: [rec('n', 'Claimed', 1)]
	});
	expect(page).toContain('Review · round 2');
	expect(page).toContain('changes asked');
	expect(page).toContain('the finding');
	expect(page).toContain('commit aaaaaaaa');
});

test('an approving round shows what the reviewer said; an unreviewed one does not claim a review', () => {
	const approved = [
		rec(
			'v',
			'Review 1',
			2,
			{ fact: 'review', of: 'r', head: head1, verdict: 'ready', by: 'reviewer' },
			{
				summary: 'Tried the badge with a clean base.'
			}
		),
		rec('r', 'READY', 9, { fact: 'ready', head: head1, round: 1 })
	];
	for (const review of [null, { says: 'approved', on: 'live', round: 1, findings: null }]) {
		const page = html({ review, trace: approved });
		expect(page).toContain('What the reviewer said');
		expect(page).toContain('Tried the badge with a clean base.');
	}
	const unreviewed = html({ review: null, trace: approved.slice(1) });
	expect(unreviewed).not.toContain('in review');
	expect(unreviewed).toContain('not reviewed at aaaaaaaa');
});

test("the clock moves with the page reload and the round limit is live's own", () => {
	const page = read('src/lib/IntentDetail.svelte');
	// The props are read again with each 30 s reload, so the clock moves with the page.
	expect(page).toMatch(/props=\{\{[^}]*now: Date\.now\(\) \}\}/);
	expect(page).toMatch(/visibleInterval\(\(\) => \{\s*if \(!load\.busy\) void load\.run\(\);/);
	const src = read('src/lib/IntentReview.svelte');
	expect(src).not.toMatch(/Date\.now\(\)|setInterval/);
	// No second copy of the round limit: live's own words (review.says) carry it.
	expect(src).not.toMatch(/of \d|ROUNDS/);
});

test('the intent page draws the section and reloads it like the board does', () => {
	const page = read('src/lib/IntentDetail.svelte');
	// Its own chunk, fetched only once there is a review, so the first load stays in budget (G-162).
	// Live's review, or a revision it holds (a submitted or live intent): then there are rounds to show.
	expect(page).toMatch(
		/\{#if intent\.review \|\| intent\.revision_head\}\s*<LazyView\s+load=\{\(\) => import\('\.\/IntentReview\.svelte'\)\}\s+props=\{\{ review: intent\.review, trace: intent\.trace, now: Date\.now\(\) \}\}/
	);
	expect(page).toContain('followIntent(name, load.run)');
	expect(read('src/lib/intents.svelte.ts')).toMatch(
		/review\?: \{[^}]*step: string;[^}]*on: string/
	);
});

test("a card says Conflict only when live found one, not for GitHub's word about main", async () => {
	const { prStatus, waitingReason } = await import('../api/shared');
	const pr: PrFacts = { base: 'main', conflict: true, review: false, queued: false, checks: [] };
	expect(waitingReason(pr, null)).not.toMatch(/conflict/);
	expect(prStatus(pr).state).not.toBe('failed');
	expect(prStatus({ ...pr, conflict: false }, 'conflict')).toEqual({
		state: 'failed',
		reason: 'merge conflict'
	});
	const { prBadge } = await import('../src/lib/stages');
	expect(prBadge(prStatus(pr).reason, pr).text).not.toBe('Conflict');
});
