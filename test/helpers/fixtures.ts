// I-311: the fixtures tests share instead of writing them by hand: a gate definition, a CI run's
// identity, and a forge that records what live posts and dispatches.
import type { CiClaims } from '../../api/ci';
import type { Check, Forge } from '../../api/forge';

export const b64 = (s: string) => Buffer.from(s).toString('base64');

const STRENGTH: Record<string, string> = { test: 'tested', review: 'guideline' };

/**
 * gate.define's input for a gate at `path` (a test, rule == 1); `extra` overrides any field. A
 * test gate is tested, a review gate a guideline and any other runner measured, unless `extra`
 * gives the strength.
 */
export const gateDef = (path: string, extra: Record<string, unknown> = {}) => ({
	title: path,
	runner: 'test',
	spec: { path },
	rule: '== 1',
	strength: STRENGTH[String(extra.runner ?? 'test')] ?? 'measured',
	source: { base64: b64(`// ${path}`) },
	...extra
});

/** What a CI run's token says about it. */
export const claims = {
	/** A push to main (or to `extra.branch`) of `sha`. */
	main: (sha = 'f'.repeat(40), extra: Partial<CiClaims> = {}): CiClaims => ({
		sha,
		ref: `refs/heads/${extra.branch ?? 'main'}`,
		pr: null,
		event: 'push',
		branch: 'main',
		runId: `run-${sha.slice(0, 8)}`,
		...extra
	}),
	/** A pull_request run of PR `n` at its merge commit `sha`. */
	pr: (n: number, sha = 'c'.repeat(40), extra: Partial<CiClaims> = {}): CiClaims => ({
		sha,
		ref: `refs/pull/${n}/merge`,
		pr: n,
		event: 'pull_request',
		runId: `run-${n}-${sha.slice(0, 8)}`,
		...extra
	})
};

/**
 * A forge that keeps the checks posted and the events dispatched; `overrides` replace or add any
 * method. refuse(why) makes posting a check throw `why` until refuse(null).
 */
export function recordingForge(overrides: Partial<Forge> = {}) {
	const posted: Check[] = [];
	const dispatched: import('../../api/forge').SnapshotTarget[] = [];
	let refused: string | null = null;
	const forge: Forge = {
		check: async (c) => {
			if (refused) throw new Error(refused);
			posted.push(c);
		},
		pulls: async () => ({}),
		dispatch: async (input) => String(dispatched.push(input)),
		...overrides
	};
	return {
		forge,
		posted,
		dispatched,
		refuse: (why: string | null) => {
			refused = why;
		}
	};
}
