// I-448: a board card says its state in badges. Every phase and every reason an open PR waits has a
// short word, its full sentence stays as the accessible name, and what can be tapped is 32px high.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import { type PrFacts, prStatus, waitingReason } from '../api/shared';
import { activity, prBadge, type Revision, type State, statusOf } from '../src/lib/stages';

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
		[{ ...pr, checks: checks('failed', 'lint', 'e2e') }, 'Failed 2'],
		[{ ...pr, draft: true }, 'Draft'],
		[{ ...pr, review: true }, 'Approval'],
		[{ ...pr, checks: checks('running', 'build') }, 'Running 1'],
		[{ ...pr, base: 'other' }, 'Not on main'],
		[pr, 'To submit']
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

test('after signing, renewal is offered only when Live has one to offer', () => {
	const sign = readFileSync('src/lib/SignRelease.svelte', 'utf8');
	// Live answers null unless a renewal is possible (test/snapshot-sign.test.ts).
	expect(sign).toMatch(
		/renewable = query\([\s\S]{0,60}deploying && !renewal && [\s\S]{0,60}renew: true/
	);
	const shown = sign.slice(sign.indexOf('</script>'), sign.indexOf("'Check renewed approvals'"));
	expect(shown).toContain('{#if renewing || (deploying && !release && renewable.value)}');
});
