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

/**
 * Records successful writes. onCheck sees every attempt, including refused checks.
 * Unconfigured PR reads, compares and timings return empty results. Other reads fail closed.
 */
export function recordingForge({
	onCheck,
	...overrides
}: Partial<Omit<Forge, 'check'>> & {
	onCheck?: (check: Check) => void | Promise<void>;
} = {}) {
	const unexpected = async (): Promise<never> => {
		throw Error('Unexpected Forge call');
	};
	const posted: Check[] = [],
		attempted: Check[] = [];
	const dispatched: import('../../api/forge').SnapshotTarget[] = [];
	let refused: string | null = null;
	const forge: Forge = {
		history: unexpected,
		compare: async () => [],
		raw: unexpected,
		openPr: unexpected,
		openPulls: unexpected,
		runTimes: async () => [],
		rulesets: unexpected,
		attestations: unexpected,
		check: async (c) => {
			attempted.push(c);
			await onCheck?.(c);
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
		attempted,
		dispatched,
		refuse: (why: string | null) => {
			refused = why;
		}
	};
}
