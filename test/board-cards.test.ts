// I-448: a board card says its state in badges. Every phase and every reason an open PR waits has a
// short word, its full sentence stays as the accessible name, and what can be tapped is 32px high.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import {
	nextStep,
	type PrFacts,
	prStatus,
	type ReviewFacts,
	type TaskFacts,
	waitingReason
} from '../api/shared';
import { cardStatus, reviewBadge } from '../src/lib/card-status';
import { offersRenewal } from '../src/lib/release-card';
import {
	activity,
	cardDetail,
	prBadge,
	type Revision,
	type State,
	statusOf,
	taskBadge,
	workerName
} from '../src/lib/stages';

const A = 'a'.repeat(40);
const word = (i: Revision & { state?: State }, claimed = false) => {
	const s = statusOf({ state: 'working', ...i }, claimed);
	return s && `${s.text} ${s.tone}`;
};

test('each delivery phase has one short word', () => {
	expect(word({ phase: 'verifying' })).toBe('Verifying busy');
	expect(word({ phase: 'verifying', verified_snapshot: '4' })).toBe('Verified good');
	expect(word({ phase: 'ready to sign' })).toBe('Ready to sign busy');
	expect(word({ phase: 'deploying' })).toBe('Deploying busy');
	expect(word({ phase: 'live' })).toBe('Live good');
	expect(word({ phase: 'needs reconciliation' })).toBe('Reconcile bad');
	const built = { phase: 'building', revision_head: A, head_sha: A };
	expect(word({ ...built, revision_state: 'ready' })).toBe('Queued quiet');
	expect(word({ ...built, revision_state: 'conflict' })).toBe('Conflict bad');
	// I-484: a rule kept it out. The card says so with the rule, never "Merge conflict".
	const refused = {
		...built,
		revision_state: 'refused',
		revision_reason: 'G-206 is already changed by I-480'
	};
	expect(word(refused)).toBe('Refused bad');
	expect(activity({ state: 'working', ...refused }, false)).toBe(
		'Refused: G-206 is already changed by I-480'
	);
	expect(word({ ...built, revision_state: 'failed' })).toBe('Failed bad');
	expect(word({ ...built, revision_state: 'paused' })).toBe('Paused busy');
	expect(word({ ...built, head_sha: 'b'.repeat(40) })).toBe('Review busy');
	expect(word({ state: 'idea' })).toBeNull();
	expect(word({ state: 'idea' }, true)).toBe('Defining quiet');
	expect(activity({ state: 'working', phase: 'deploying' }, false)).toBe('Signed · deploying');
});

const pr: PrFacts = { base: 'main', conflict: false, review: false, queued: false, checks: [] };
const checks = (state: 'failed' | 'running', ...names: string[]) =>
	names.map((name) => ({ name, state }));

test('every reason an open PR waits has its own word; the sentence stays as the label', () => {
	const cases: [PrFacts | undefined, string][] = [
		[undefined, 'Not read'],
		// I-484: GitHub's conflict with main is no reason; live's own is (statusOf above).
		[{ ...pr, conflict: true }, 'Waits for READY'],
		[{ ...pr, changes_requested: true }, 'Changes'],
		[{ ...pr, checks: checks('failed', 'lint') }, 'lint'],
		[{ ...pr, checks: checks('failed', 'lint', 'e2e') }, 'lint +1'],
		[{ ...pr, checks: checks('failed', 'a name too long for a card', 'e2e') }, 'e2e +1'],
		[{ ...pr, checks: checks('failed', 'a name too long for a card') }, 'Failed 1'],
		[{ ...pr, draft: true }, 'Draft'],
		[{ ...pr, checks: checks('running', 'build') }, 'Running 1'],
		[{ ...pr, base: 'other' }, 'Not on main'],
		[pr, 'Waits for READY']
	];
	for (const [facts, text] of cases) {
		const badge = prBadge(waitingReason(facts, null), facts);
		expect(badge.text).toBe(text);
		expect(badge.label).toBe(prStatus(facts).reason);
	}
	expect(prBadge('a reason added later', pr)).toMatchObject({
		text: 'Waiting',
		label: 'a reason added later'
	});
});

const dir = mkdtempSync(join(import.meta.dir, '../node_modules/.cache-badge-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('a badge has an accessible name, as a fact, a link and a button', async () => {
	const built = await Bun.build({
		entrypoints: ['src/lib/Badge.svelte'],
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
	const Badge = (await import(built.outputs[0].path)).default;
	const draw = (props: object) =>
		render(Badge, { props: { label: 'merge conflict', ...props } }).body;
	expect(draw({ text: 'Conflict' })).toMatch(
		/<span[^>]*role="img"[^>]*aria-label="merge conflict"/
	);
	expect(draw({ href: 'https://example.com/' })).toMatch(/<a[^>]*aria-label="merge conflict"/);
	expect(draw({ onclick() {} })).toMatch(/<button[^>]*aria-label="merge conflict"/);
});

test('links and buttons on a card take a tap of 32px and sit above the card button', () => {
	const tap = /\.tap \{([^}]*)\}[\s\S]*\.tap::after \{([^}]*)\}/.exec(
		readFileSync('src/lib/Badge.svelte', 'utf8')
	);
	expect(tap?.[1]).toContain('min-width: 2rem');
	expect(tap?.[1]).toContain('z-index: var(--z-raised)');
	expect(tap?.[2]).toContain('height: 2rem');
});

test('after signing, renewal is offered when Live has one or could not say, never otherwise', () => {
	const signed = { deploying: true, release: false, renewing: false };
	const answer = (value?: boolean, error: string | null = null) => ({ value, error });
	expect(offersRenewal(signed, answer(true))).toBe(true);
	expect(offersRenewal(signed, answer(false))).toBe(false);
	expect(offersRenewal(signed, answer())).toBe(false);
	// The check failed, on the first load or later: the button leads to the reason.
	expect(offersRenewal(signed, answer(undefined, 'stale_review'))).toBe(true);
	expect(offersRenewal(signed, answer(false, 'unreviewed_head'))).toBe(true);
	// A proposal to sign comes first; nothing is renewed before a signature.
	expect(offersRenewal({ ...signed, release: true }, answer(true))).toBe(false);
	expect(offersRenewal({ ...signed, deploying: false }, answer(true))).toBe(false);
	// Once opened, the way back stays.
	expect(offersRenewal({ ...signed, release: true, renewing: true }, answer(false))).toBe(true);
});

test('a card names its worker, and its tooltip holds what the badges shorten', () => {
	const claim = { agent: 'Claude Code (maia)', actor: 'Ada', expires_at: '2026-12-14T16:00:00Z' };
	expect(workerName(claim)).toBe('Claude');
	expect(workerName({ ...claim, agent: null, actor: 'Ada Lovelace' })).toBe('Ada');
	const waits = ['I-1', 'I-2', 'I-3', 'I-4'].map((name) => ({
		name,
		level: 'merged',
		state: 'idea'
	}));
	const said = cardDetail({ verified_snapshot: '4', waits }, ['Verifying', null], claim);
	for (const part of [
		'Snapshot S-4',
		'Verifying',
		'waits for I-1, I-2, I-3, I-4',
		'Claude Code (maia), lease until'
	])
		expect(said).toContain(part);
	expect(cardDetail({ delegate_to: 'claude' }, [null])).toBe('delegated to Claude');
	expect(cardDetail({}, [null])).toBe('');
});

test('wrapped need chips keep their 32px apart', () => {
	const rem = (file: string, what: RegExp) =>
		Number(what.exec(readFileSync(`src/lib/${file}`, 'utf8'))?.[1]);
	const chip = rem('Badge.svelte', /min-height: ([\d.]+)rem/);
	expect(chip + rem('Needs.svelte', /row-gap: ([\d.]+)rem/)).toBeGreaterThanOrEqual(2);
});

test('a card says in a word what the agent it was given to does, and since when it is silent', () => {
	const now = Date.parse('2026-12-14T12:00:00Z');
	const before = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
	const started: TaskFacts = {
		id: 't',
		intent_id: 'i',
		intent: 'I-1',
		kind: 'start',
		agent: 'cloud-worker',
		note: null,
		asked_by: 'Ada',
		place: '1',
		created_at: before(6),
		asked_at: before(6),
		sent_at: before(5),
		error: null,
		delivered: false,
		question: null,
		pr_number: null,
		held: false,
		claimed_at: null,
		expires_at: null,
		ready: null
	};
	const claimed = { ...started, held: true, claimed_at: before(4), expires_at: before(-10) };
	const said = (t: Partial<TaskFacts>) => {
		const b = taskBadge({ ...started, ...t }, now);
		return b && `${b.text} ${b.tone}`;
	};
	expect(said({ error: 'waiting', sent_at: null })).toBe('Queued 6m quiet');
	expect(said({})).toBe('Started 5m quiet');
	expect(said({ error: 'unconfirmed: no answer', sent_at: null })).toBe('Started? bad');
	expect(said(claimed)).toBe('Agent works 4m busy');
	expect(said({ ...claimed, expires_at: before(10) })).toBe('Silent 20m bad');
	expect(said({ ...claimed, question: 'Which?' })).toBe('Agent asks busy');
	expect(said({ ...claimed, pr_number: 7, ready: A })).toBe('READY good');
	expect(said({ error: 'refused: 403' })).toBe('Not started bad');
	expect(said({ error: 'withdrawn' })).toBeNull();
	expect(taskBadge(started, now)?.label).toBe('cloud worker started · asked by Ada');
});

test('a card shows who holds the intent now, not what an earlier agent did with it', () => {
	const now = Date.now();
	const at = new Date(now - 60_000).toISOString();
	const stopped = {
		kind: 'start',
		agent: 'cloud-worker',
		created_at: at,
		asked_at: at,
		sent_at: at,
		claimed_at: at,
		error: null,
		held: false
	} as TaskFacts;
	expect(taskBadge(stopped, now, false)?.text).toBe('Stopped');
	expect(taskBadge(stopped, now, true)).toBeNull();
	const held = { ...stopped, held: true, expires_at: new Date(now + 600_000).toISOString() };
	expect(taskBadge(held, now, true)?.text).toStartWith('Agent works');
	expect(readFileSync('src/lib/IntentBoard.svelte', 'utf8')).toContain(
		'taskBadge(board.tasks[i.id]!, now, !!c)'
	);
});

const NOW = Date.parse('2026-12-14T12:00:00Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const FACTS: ReviewFacts = {
	intent_id: 'i',
	intent: 'I-1',
	ready: 'r',
	head: A,
	round: 2,
	ready_at: ago(9),
	ended: false,
	verdict: null,
	reviewer: { error: null, sent_at: ago(5), asked_at: ago(6), at: ago(8) },
	back: null,
	...{ decided: null, hold: null },
	marks: { voided: false, reopened: false, submitted: true },
	question: null,
	todos: 0,
	claimed_until: null,
	brake: false,
	refused: null,
	pr: { head: A, base: 'main', draft: false, changes_requested: false, queued: false }
};
const BACK: NonNullable<ReviewFacts['back']> = {
	how: 'start',
	at: ago(2),
	error: null,
	sent_at: ago(2),
	asked_at: ago(2),
	held: false,
	claimed_at: null,
	expires_at: null,
	heard: null
};

test('I-462: every card between idea and live says its step, its round and since when', () => {
	const now = Date.parse('2026-12-14T12:00:00Z');
	const before = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
	const facts = FACTS;
	const yes = { verdict: { id: 'v', result: 'ready' as const, at: before(3) } };
	const no = { verdict: { id: 'v', result: 'findings' as const, at: before(3) } };
	const said = (more: Partial<ReviewFacts>, beside = {}) =>
		reviewBadge({ ...facts, ...more }, beside, now)?.text ?? null;
	expect(said({})).toBe('Review 2 of 3 · 5m');
	expect(said({ reviewer: { ...facts.reviewer!, error: 'refused: 403' } })).toBe(
		'No reviewer · 5m'
	);
	expect(said({ question: 'Which?' })).toBe('Waits for your answer · 9m');
	expect(said({ ...no, back: BACK })).toBe('Repair 2 of 3 · 2m');
	expect(said({ ...no, back: { ...BACK, error: 'withdrawn' } })).toBe('Nobody repairs · 2m');
	expect(said({ pr: { ...facts.pr!, head: 'b'.repeat(40) } })).toBe('Branch moved · 9m');
	// An approved commit that is not submitted yet names what it waits for.
	expect(said(yes)).toBe('Submitting · 3m');
	expect(said({ ...yes, pr: { ...facts.pr!, changes_requested: true } })).toBe(
		'GitHub: changes · 3m'
	);
	expect(said({ ...yes, refused: 'another intent already uses its branch' })).toBe(
		'Not submitted · 3m'
	);
	const waits = [{ name: 'I-459', level: 'merged', state: 'working' }];
	expect(said(yes, { waits })).toBe('Waits for I-459 · 3m');
	expect(said(yes, { revision_head: A, revision_state: 'ready' })).toBeNull();
	for (const revision_state of ['failed', 'conflict', 'refused', 'paused'])
		expect(said(yes, { revision_head: A, revision_state })).toBe('Repair 2 of 3 · 3m');

	const card = { state: 'working' as const, state_since: before(600), pr_number: 7 };
	const status = (more: object) => cardStatus({ ...card, ...more }, false, now)?.text ?? null;
	const submitted = { submitted_at: before(8), revision_state: 'ready' };
	expect(status({ phase: 'building', ...submitted })).toBe('Queued 8m');
	expect(status({ phase: 'verifying', ...submitted })).toBe('Verifying 8m');
	const verified = { ...submitted, verified_snapshot: '4', verified_at: before(4) };
	expect(status({ phase: 'verifying', ...verified })).toBe('Verified 4m');
	expect(status({ phase: 'ready to sign', ...verified, released_at: before(1) })).toBe(
		'Ready to sign 1m'
	);
	expect(status({ phase: 'deploying', ...verified, released_at: before(1) })).toBe('Deploying 1m');
	expect(status({ pr_number: null })).toBe('Waits for a builder 10h');
	expect(status({ pr_number: null, state: 'defined' })).toBe('Waits for a builder 10h');
	// What was delivered before there were phases, and an idea, wait for nobody.
	for (const state of ['live', 'archived', 'idea'])
		expect(status({ pr_number: null, state })).toBeNull();
	expect(status({ pr_number: 7 })).toBeNull(); // its pull request says the reason
	expect(prBadge(waitingReason(pr, null), { ...pr, pushed_at: before(30) }, now).text).toBe(
		'Waits for READY 30m'
	);
});

/** Every combination of these, one after the other. */
function* every<T extends Record<string, readonly unknown[]>>(
	axes: T
): Generator<{ [K in keyof T]: T[K][number] }> {
	const keys = Object.keys(axes);
	const at = keys.map(() => 0);
	for (;;) {
		yield Object.fromEntries(keys.map((k, n) => [k, axes[k]![at[n]!]])) as never;
		let n = 0;
		while (n < keys.length && ++at[n]! === axes[keys[n]!]!.length) at[n++] = 0;
		if (n === keys.length) return;
	}
}

test('I-462: no combination of facts leaves a card blank, untrue or without a next step', () => {
	const reviewer = (error: string | null, sent: number | null, asked: number | null) => ({
		...{ error, at: ago(90) },
		sent_at: sent === null ? null : ago(sent),
		asked_at: asked === null ? null : ago(asked)
	});
	const back = (more: object) => ({
		...BACK,
		at: ago(40),
		sent_at: ago(40),
		asked_at: ago(40),
		...more
	});
	const held = { held: true, claimed_at: ago(30), expires_at: ago(-9) };
	const REVIEWERS = [
		null,
		reviewer('waiting', null, null),
		reviewer('unconfirmed', null, 1),
		reviewer(null, 5, 5),
		reviewer(null, 70, 70),
		reviewer('unconfirmed: no answer', null, 20),
		reviewer('refused: 403', 20, 20),
		reviewer('withdrawn', 20, 20)
	];
	const BACKS = [
		null,
		back({ error: 'waiting', sent_at: null, asked_at: null }),
		back({ error: 'unconfirmed', sent_at: null, asked_at: ago(1) }),
		back({ sent_at: ago(5) }),
		back(held),
		back({ ...held, expires_at: ago(20) }),
		back({ claimed_at: ago(30) }),
		back({}),
		back({ error: 'unconfirmed: no answer', sent_at: null }),
		back({ error: 'refused: 403' }),
		back({ error: 'withdrawn' }),
		back({ how: 'tell', at: ago(5), sent_at: ago(5) }),
		back({ how: 'tell' }),
		back({ how: 'tell', ...held })
	];
	const ALIVE = [1, 2, 3, 4, 11, 13].map((n) => BACKS[n]);
	const PRS = [
		FACTS.pr,
		null,
		...[
			{ head: 'b'.repeat(40) },
			{ draft: true },
			{ base: 'next' },
			{ changes_requested: true },
			{ queued: true }
		].map((p) => ({ ...FACTS.pr!, ...p }))
	];
	const decided = (how: string, at: number, to: string | null = null) => ({ how, to, at: ago(at) });
	const marks = (more: object) => ({ marks: { ...FACTS.marks, ...more } });
	const no = (how: string) => ({ hold: { how, at: ago(1) }, ...marks({ voided: true }) });
	/** What was said about who works on it, with everything that follows from it. */
	const WORDS = [
		{},
		{ decided: decided('given', 95, 'cloud-worker') },
		{ decided: decided('given', 1, 'cloud-worker') },
		{ decided: decided('given', 95, 'claude') },
		{ decided: decided('taken', 95) },
		{ decided: decided('taken', 1), ...marks({ voided: true }) },
		{ decided: decided('taken', 1), ...no('taken') },
		{ decided: decided('given', 1, 'cloud-worker'), ...marks({ voided: true }) },
		{ decided: decided('stop', 1), ...no('stop') },
		{ decided: decided('go', 1), ...marks({ reopened: true }) },
		{ decided: decided('go', 1, 'cloud-worker'), ...marks({ voided: true, reopened: true }) },
		marks({ submitted: false })
	];
	const REVISIONS = [
		null,
		'ready',
		'checking',
		'verified',
		'failed',
		'conflict',
		'refused',
		'paused'
	] as const;
	const PHASE: Record<string, string> = { checking: 'verifying', verified: 'ready to sign' };
	const verdict = (result: string) => ({ id: 'v', result, at: ago(60) });
	const untrue: string[] = [];
	let walked = 0;

	const walk = (axes: Record<string, readonly unknown[]>) => {
		for (const { revision, waits, word, ...more } of every(axes)) {
			const r = { ...FACTS, ready_at: ago(80), ...more, ...(word as object) } as ReviewFacts;
			const card = {
				...{ state: 'working' as const, state_since: ago(99), pr_number: 7, reviewing: 'ready' },
				...(revision
					? {
							...{ revision_head: A, revision_state: revision as string, submitted_at: ago(50) },
							phase: PHASE[revision as string] ?? 'building'
						}
					: {}),
				waits: (waits ?? null) as never
			};
			const n = nextStep(r, card, NOW);
			const badge = reviewBadge(r, card, NOW);
			walked++;
			const red = ['failed', 'conflict', 'refused', 'paused'].includes(revision as string);
			const inside = !!revision && !red && r.marks.submitted && !r.marks.voided;
			const person = !!r.hold || !!r.question;
			const ok = r.pr && r.pr.head === A && r.pr.base === 'main' && !r.pr.draft && !r.pr.queued;
			const fine = !!ok && !r.pr!.changes_requested;
			const starts = [r.reviewer?.error, r.back?.error].includes('waiting');
			const open =
				!r.verdict && [...REVIEWERS.slice(1, 4), FACTS.reviewer].includes(r.reviewer as never);
			const why: [unknown, string][] = [
				[!badge && !cardStatus(card, false, NOW), 'blank card'],
				[!n.says || (!n.word && !inside), 'says nothing'],
				[n.act && person, 'live acts against a person'],
				[
					n.act === 'submit' &&
						(r.verdict?.result !== 'ready' ||
							!fine ||
							r.todos ||
							card.waits ||
							r.marks.voided ||
							inside ||
							red),
					'submits what may not be'
				],
				[n.act === 'review' && (r.verdict || inside || r.marks.voided), 'reviews again'],
				[
					n.act &&
						n.act !== 'ask' &&
						n.act !== 'submit' &&
						n.act !== 'review' &&
						r.round === 3 &&
						!r.marks.reopened,
					'starts past the last round'
				],
				[r.hold && !n.tap, "goes on over a person's no"],
				[n.act === 'repair' && inside, 'repairs what is submitted'],
				[
					n.on === 'live' && !n.act && !(inside && fine && !person),
					'says live acts, and it does not'
				],
				[
					n.on === 'agent' &&
						!ALIVE.includes(r.back as never) &&
						!open &&
						!(r.claimed_until && Date.parse(r.claimed_until) > NOW),
					'names an agent that is not there'
				],
				[
					n.on === 'others' && !n.act && !card.waits && !(starts && !r.brake),
					'waits for nothing that is there'
				],
				[
					n.on === 'person' && !n.tap && !r.question && !(starts && r.brake) && !(inside && !fine),
					'names no step for the person'
				],
				[n.tap && r.question && !r.hold, 'taps past a question'],
				[/Submit/.test(n.word) && n.act !== 'submit', 'says Submitting and is not']
			];
			for (const [wrong, what] of why)
				if (wrong && untrue.length < 5)
					untrue.push(`${what}: ${JSON.stringify({ n, r, revision })}`);
		}
	};
	walk({
		verdict: [null, verdict('ready'), verdict('findings')],
		revision: REVISIONS,
		reviewer: REVIEWERS,
		back: BACKS,
		word: WORDS,
		question: [null, 'Which?'],
		ended: [true, false],
		brake: [true, false],
		round: [1, 3]
	});
	walk({
		verdict: [null, verdict('ready'), verdict('findings')],
		revision: REVISIONS,
		pr: PRS,
		claimed_until: [null, ago(-9), ago(9)],
		word: [WORDS[0], WORDS[2], WORDS[6], WORDS[8]],
		question: [null, 'Which?'],
		back: [null, BACKS[4], BACKS[9]],
		todos: [0, 2],
		waits: [null, [{ name: 'I-459', level: 'merged', state: 'working' }]],
		refused: [null, 'a reason']
	});
	expect(untrue).toEqual([]);
	expect(walked).toBeGreaterThan(300_000);
}, 60_000);

test('I-484: a refusal says what the builder can do about it', async () => {
	const { redOf } = await import('../api/ops/reviews');
	const said = (revision_reason: string) =>
		redOf(
			{} as never,
			{
				head: A,
				revision_head: A,
				revision_state: 'refused',
				revision_reason
			} as never
		);
	// Another intent changes the check first: no change of the branch helps, the new base does.
	const first = await said('G-206 is already changed by I-480');
	expect(first).toContain('Live refused it: G-206 is already changed by I-480.');
	expect(first).toContain('Wait until I-480 is verified, then merge the newest verified commit');
	expect(first).not.toContain('Change the branch');
	const own = await said('its check change for G-162 is looser');
	expect(own).toContain('Change the branch so that no longer holds');
	expect(own).not.toContain('merge');
});
