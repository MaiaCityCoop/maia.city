// I-213: the one list of the checks GitHub requires before a branch moves. Everything else is
// derived from it: the names the judge posts (api/forge.ts), the branch rules
// (.github/rulesets/checks-*.json, written by `bun scripts/rulesets.ts write`), and the
// check origins. A check is pinned to the App that posts it, so no
// status from another token can stand in for it. No imports: the CI jobs read it without
// `bun install`.

/** GitHub Actions: checks named after a workflow job. */
export const ACTIONS_APP = 15368;
/** The avenMAIA App, the judge's voice on GitHub. */
export const MAIA_APP = 6094862;

export type Branch = 'main' | 'next' | 'live';

export const CHECK = {
	/** gates.yml through gate-runner.yml's report job, on each PR into main. */
	gates: { name: 'gates / gates', app: ACTIONS_APP, on: ['main'] },
	/** ci.yml's ci job, on each PR into main. */
	ci: { name: 'ci', app: ACTIONS_APP, on: ['main'] },
	/** The judge, when a PR's gate run ends: every planned gate reported and passed (I-53). */
	judge: { name: 'maia judge', app: MAIA_APP, on: ['main'] },
	/** CI passed this tree on main (I-68): posted on next's head; a live promotion carries it. */
	carried: { name: 'maia ci', app: MAIA_APP, on: ['next', 'live'] },
	/** A person signed the release this next commit is, with their passkey (I-11, I-213). */
	release: { name: 'maia release', app: MAIA_APP, on: ['live'] }
} as const satisfies Record<string, { name: string; app: number; on: readonly Branch[] }>;

export type CheckKey = keyof typeof CHECK;

export const BRANCHES: readonly Branch[] = ['main', 'next', 'live'];

/** The checks a branch requires, in the order of CHECK. */
export const requiredOn = (branch: string) =>
	Object.values(CHECK).filter((c) => (c.on as readonly string[]).includes(branch));

/** I-319: what a check says, the one way every reader counts it. */
export type CheckState = 'passed' | 'failed' | 'running';
/** A check run or a commit status, as GitHub's GraphQL answers them. */
export type CheckContext =
	| { name: string; status: string; conclusion: string | null; title?: string | null }
	| { context: string; state: string };

/** Completed check runs that let a PR merge: GitHub's own rule for required checks. */
const PASSING = ['SUCCESS', 'SKIPPED', 'NEUTRAL'];

/**
 * I-319: the one check classifier. A check run passes when it completed SUCCESS, SKIPPED or NEUTRAL
 * and is running until it completes; a commit status passes on SUCCESS and runs while PENDING or
 * EXPECTED. Everything else failed.
 */
export function checkState(c: CheckContext): { name: string; state: CheckState } {
	if ('context' in c) {
		const running = c.state === 'PENDING' || c.state === 'EXPECTED';
		return {
			name: c.context,
			state: c.state === 'SUCCESS' ? 'passed' : running ? 'running' : 'failed'
		};
	}
	if (c.status !== 'COMPLETED') return { name: c.name, state: 'running' };
	return { name: c.name, state: PASSING.includes(c.conclusion ?? '') ? 'passed' : 'failed' };
}
