// I-60, I-252: the pipeline's healing pass, decided from facts alone, run by live's pipeline
// actor (api/ops/pipeline-actor.ts, I-266); I-319: the one copy, the manual script is gone. It
// compares what should be true (main checked, next and live checked and serving their branch's
// head, every open PR into main with checks) with what is, and names what to start, re-run,
// cancel, reopen, land, drop or raise.

/** The workflow file each healed workflow runs from. */
export const WORKFLOW_FILE: Record<Workflow, string> = {
	ci: 'ci.yml',
	gates: 'gates.yml',
	deploy: 'deploy.yml'
};

/** GitHub's mergeStateStatus values with which a PR merges at once (I-163). */
export const MERGEABLE_NOW = new Set(['CLEAN', 'UNSTABLE', 'HAS_HOOKS']);

export type Workflow = 'ci' | 'gates' | 'deploy';
export type Run = {
	id: number;
	workflow: Workflow;
	sha: string;
	status: 'completed' | 'in_progress' | 'queued' | 'waiting' | 'requested' | 'pending';
	conclusion: string | null;
	created: number;
};
export type Facts = {
	signed?: string;
	now: number;
	branches: { name: 'main' | 'next' | 'live'; carried?: string; sha: string; at: number }[];
	/**
	 * base: the branch a PR goes into; only PRs into main run CI and the gates (I-68). head, state
	 * (GitHub's mergeStateStatus) and opened let the watchdog land a stuck promotion (I-163).
	 */
	prs: {
		number: number;
		sha: string;
		at: number;
		base?: string;
		head?: string;
		state?: string;
		opened?: number;
		/** I-213: the checks that passed on the head, by name. */
		passed?: string[];
	}[];
	runs: Run[];
	served: { env: 'next' | 'live'; commit: string | null }[];
};
export type Action =
	| { do: 'dispatch'; workflow: Workflow; ref: string }
	| { do: 'reopen'; pr: number }
	| { do: 'rerun'; run: number }
	| { do: 'cancel'; run: number }
	| import('./forge-promote').Promotion
	| { do: 'drop'; pr: number; branch: string; why: 'red' | 'conflict' }
	| { do: 'alarm'; pr: number; base: string; minutes: number; missing: string[] };

/** Runs that ended without a verdict; a real failure is left alone, or re-runs would loop. */
const DROPPED = new Set(['cancelled', 'timed_out', 'startup_failure']);
/** What each branch must have run on its head. */
const NEEDS: Record<string, Workflow[]> = {
	main: ['ci', 'gates'],
	next: ['gates'],
	live: ['gates']
};

/** I-163: a promotion PR that can merge now but is still open after this long is landed. */
export const STUCK_MS = 2 * 60_000;
/** I-213: a promotion that cannot merge after this long is an alarm naming what it waits on. */
export const STALL_MS = 10 * 60_000;

/** The newest run of a workflow for a commit, or undefined. */
const latest = (runs: Run[], workflow: Workflow, sha: string) =>
	runs
		.filter((r) => r.workflow === workflow && r.sha === sha)
		.sort((a, b) => b.created - a.created)[0];

/** What to do about the newest run of one workflow on one head: nothing, re-run or cancel. */
function heal(run: Run, now: number, hungMs: number): Action | null {
	if (run.status !== 'completed')
		return now - run.created > hungMs ? { do: 'cancel', run: run.id } : null;
	return DROPPED.has(run.conclusion ?? '') ? { do: 'rerun', run: run.id } : null;
}

/**
 * I-203: why an open revert of main can never land, if it cannot: its own ci or gates really
 * failed, or it conflicts with main. Its intent is already back in working (I-21), so the revert is
 * closed and the fix goes back there. A run still going or dropped decides nothing.
 */
function revertStuck(
	pr: Facts['prs'][number],
	runs: (Run | undefined)[]
): 'red' | 'conflict' | null {
	if (!(pr.head ?? '').startsWith('revert/')) return null;
	if (pr.state === 'DIRTY') return 'conflict';
	return runs.some((r) => r?.status === 'completed' && r.conclusion === 'failure') ? 'red' : null;
}

/** I-203: the note a stuck revert of main is closed with. */
export function dropNote(a: Extract<Action, { do: 'drop' }>) {
	const intent = /^revert\/(I-\d+)$/.exec(a.branch)?.[1];
	return [
		a.why === 'red'
			? 'This revert cannot land: its own checks failed.'
			: 'This revert cannot land: it conflicts with main.',
		intent
			? `${intent} is back in working; fix it there and ship it again.`
			: 'The change it reverts needs a person to fix it on main.',
		'Closed by the reconcile pass; its branch is deleted so the next red main can open a fresh revert (I-203).'
	].join('\n\n');
}

export function reconcile(
	f: Facts,
	opts: { graceMs: number; hungMs: number; required?: Record<string, string[]> }
): Action[] {
	const settled = (at: number) => f.now - at >= opts.graceMs;
	const actions: Action[] = [];
	for (const b of f.branches.filter((b) => settled(b.at))) {
		for (const w of NEEDS[b.name]) {
			const r = latest(f.runs, w, b.sha);
			const a = r
				? heal(r, f.now, opts.hungMs)
				: { do: 'dispatch' as const, workflow: w, ref: b.name };
			if (a) actions.push(a);
		}
		const served = f.served.find((s) => s.env === b.name);
		if (served && served.commit !== b.sha)
			actions.push({ do: 'dispatch', workflow: 'deploy', ref: b.name });
	}
	// I-163: a promotion that is green and mergeable but still open missed its auto-merge.
	for (const pr of f.prs) {
		const { base } = pr;
		const promotion =
			(base === 'next' || base === 'live') && (pr.head ?? '').startsWith('promote/');
		const stuck = f.now - (pr.opened ?? pr.at) > STUCK_MS;
		if (promotion && stuck && MERGEABLE_NOW.has(pr.state ?? ''))
			actions.push({ do: 'promote', to: base, sha: pr.sha });
		// I-213: one that cannot merge says which required check its head lacks, instead of waiting.
		const age = f.now - (pr.opened ?? pr.at);
		if (promotion && age > STALL_MS && !MERGEABLE_NOW.has(pr.state ?? '')) {
			const need = opts.required?.[pr.base ?? ''] ?? [];
			const missing = need.filter((c) => !(pr.passed ?? []).includes(c));
			const minutes = Math.round(age / 60_000);
			actions.push({ do: 'alarm', pr: pr.number, base: pr.base ?? '', minutes, missing });
		}
	}
	// I-68: promotions into next and live run no workflow; the judge posts their check.
	for (const pr of f.prs.filter((p) => settled(p.at) && (p.base ?? 'main') === 'main')) {
		const runs = (['ci', 'gates'] as const).map((w) => latest(f.runs, w, pr.sha));
		const why = revertStuck(pr, runs);
		if (why) {
			actions.push({ do: 'drop', pr: pr.number, branch: pr.head!, why });
			continue;
		}
		if (runs.every((r) => !r)) {
			actions.push({ do: 'reopen', pr: pr.number });
			continue;
		}
		for (const r of runs) {
			const a = r && heal(r, f.now, opts.hungMs);
			if (a) actions.push(a);
		}
	}
	// Recover lost webhooks and signed deliveries on the existing actor tick.
	const main = f.branches.find((b) => b.name === 'main')?.sha;
	const add = (to: 'next' | 'live', sha: string) => {
		if (f.branches.find((b) => b.name === to)?.carried === sha) return;
		if (!actions.some((a) => a.do === 'promote' && a.to === to && a.sha === sha))
			actions.push({ do: 'promote', to, sha });
	};
	if (
		main &&
		NEEDS.main!.every((w) => {
			const r = latest(f.runs, w, main);
			return r?.status === 'completed' && r.conclusion === 'success';
		})
	)
		add('next', main);
	if (f.signed) add('live', f.signed);
	return actions;
}
