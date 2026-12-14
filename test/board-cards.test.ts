// I-448: a board card says its state in badges. Every phase and every reason an open PR waits has a
// short word, its full sentence stays as the accessible name, and what can be tapped is 32px high.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import {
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
		[{ ...pr, conflict: true }, 'Conflict'],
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

test('I-462: every card between idea and live says its step, its round and since when', () => {
	const now = Date.parse('2026-12-14T12:00:00Z');
	const before = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
	const facts: ReviewFacts = {
		intent_id: 'i',
		intent: 'I-1',
		ready: 'r',
		head: A,
		round: 2,
		ready_at: before(9),
		builder: 'b',
		verdict: null,
		reviewer: { error: null, sent_at: before(5), asked_at: before(6) },
		back: null,
		question: null,
		todos: 0,
		gates: false,
		head_sha: A
	};
	const yes = { verdict: { id: 'v', result: 'ready' as const, at: before(3), session: null } };
	const no = { verdict: { id: 'v', result: 'findings' as const, at: before(3), session: null } };
	const said = (more: Partial<ReviewFacts>, beside = {}) =>
		reviewBadge({ ...facts, ...more }, beside, now)?.text ?? null;
	expect(said({})).toBe('Review 2 of 3 · 5m');
	expect(said({ reviewer: null })).toBe('Needs a reviewer 2 of 3 · 9m');
	expect(said({ question: 'Which?' })).toBe('Waits for your answer · 9m');
	const back = { how: 'start' as const, at: before(2), heard: null };
	expect(said({ ...no, back })).toBe('Changes asked 2 of 3 · 2m');
	expect(said({ head_sha: 'b'.repeat(40) })).toBe('Branch moved · 9m');
	// An approved commit that is not submitted yet names what it waits for.
	expect(said(yes)).toBe('Submitting · 3m');
	expect(said({ ...yes, gates: true })).toBe('Waits for your signature on the checks · 3m');
	const waits = [{ name: 'I-459', level: 'merged', state: 'working' }];
	expect(said(yes, { waits })).toBe('Waits for I-459 · 3m');
	const lane = { installing: false, last_delivery: { seconds: 300, limit: 420 } };
	expect(said(yes, { lane })).toBe('Submitting · 3m');
	expect(said(yes, { lane: { ...lane, installing: true } })).toBe('Waits for the release · 3m');
	expect(said(yes, { lane: { ...lane, last_delivery: { seconds: 900, limit: 420 } } })).toBe(
		'Waits for the delivery · 3m'
	);
	expect(said(yes, { revision_head: A, revision_state: 'ready' })).toBeNull();
	expect(said(yes, { revision_head: A, revision_state: 'failed' })).toBe(
		'Changes asked 2 of 3 · 3m'
	);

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
	expect(status({ pr_number: 7 })).toBeNull(); // its pull request says the reason
	expect(prBadge(waitingReason(pr, null), { ...pr, pushed_at: before(30) }, now).text).toBe(
		'Waits for READY 30m'
	);
});
