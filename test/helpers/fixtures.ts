// I-311: the fixtures tests share instead of writing them by hand: a gate definition, a CI run's
// identity, and a forge that records what live posts and dispatches.
import type { CiClaims } from '../../api/ci';
import type { PrWrite, Forge } from '../../api/forge';

export const b64 = (s: string) => Buffer.from(s).toString('base64');

const STRENGTH: Record<string, string> = {
	test: 'tested',
	review: 'guideline'
};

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

export const claims = {
	main: (sha = 'f'.repeat(40), extra: Partial<CiClaims> = {}): CiClaims => ({
		sha,
		ref: 'refs/heads/main',
		pr: null,
		event: 'push',
		branch: 'main',
		runner: 'billing',
		runId: 'run-' + sha.slice(0, 8),
		...extra
	})
};

export const scorePr = (title: string) => ({
	kind: 'pr' as const,
	branch: 'avenMAIA/rule-scores',
	title,
	body: 'Fixture',
	draft: true,
	files: [{ path: 'test/evals/rule-scores.json', content: '{}' }]
});

export async function claimedPr(
	{ run, ctx }: Pick<import('./local').Local, 'run' | 'ctx'>,
	branch: string
) {
	const { id: intent } = await run('intent.create', {
		title: branch,
		state: 'working'
	});
	const {
		claim: { token }
	} = await run('intent.claim', { intent });
	await run('intent.update', { intent, branch });
	const { holderOf } = await import('../../api/ops/intent-edit');
	return {
		kind: 'pr' as const,
		branch,
		title: branch,
		draft: false,
		body: '',
		intent,
		token,
		holder: holderOf(ctx)
	};
}

/** Record PR attempts separately from successful writes. Unconfigured writes fail closed. */
export function recordingForge({ openPr, ...overrides }: Partial<Forge> = {}) {
	const unexpected = async (): Promise<never> => {
		throw Error('Unexpected Forge call');
	};
	const posted: PrWrite[] = [],
		attempted: PrWrite[] = [];
	const dispatched: import('../../api/forge').SnapshotTarget[] = [];
	let refused: string | null = null;
	const forge: Forge = {
		history: unexpected,
		compare: async () => [],
		raw: unexpected,
		openPulls: unexpected,
		start: unexpected,
		runTimes: async () => [],
		rulesets: unexpected,
		attestations: unexpected,
		openPr: async (pr) => {
			attempted.push(pr);
			if (refused) throw new Error(refused);
			const number = await (openPr ?? unexpected)(pr);
			posted.push(pr);
			return number;
		},
		pulls: async () => ({}),
		dispatch: async (input) => String(dispatched.push(input)),
		...overrides
	};
	return {
		forge,
		posted,
		attempted,
		dispatched,
		refuse: (why: string | null) => {
			refused = why;
		}
	};
}
