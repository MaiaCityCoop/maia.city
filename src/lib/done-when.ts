// I-463: the one list that says when an intent is done. DoneWhen.svelte only draws it.
import { stamp } from './format';
import type { Gate, Todo } from './intents.svelte';

/** One check of a verification, as intent.get answers it (api/ops/intent-checks.ts). */
export type CheckResult = {
	gate: string | null;
	name: string | null;
	title: string;
	passed: boolean | null;
	value: number | null;
	rule: string | null;
	runner: string | null;
	baseline: number | null;
};
export type IntentChecks = {
	total: number;
	state: 'waiting' | 'passed' | 'failed';
	at: string | null;
	snapshot: string | null;
	run: string | null;
	own: CheckResult[];
	failed: CheckResult[];
};

/** A short list is shown whole; a longer one folds its finished steps. */
const WHOLE = 6;
type Step = { todo: Todo; proofs: Gate[] };

/** Todos in order, each followed by its proofs; a proof stands once, unlinked ones come last. */
export function doneWhen(todos: Todo[], gates: Gate[]) {
	const left = new Map(gates.filter((g) => g.required).map((g) => [g.id, g]));
	const steps = todos.map((todo): Step => {
		const proofs = (todo.proofs ?? []).flatMap((id) => left.get(id) ?? []);
		for (const p of proofs) left.delete(p.id);
		return { todo, proofs };
	});
	const folds = (s: Step) =>
		todos.length > WHOLE && s.todo.done && s.proofs.every((p) => p.pass === true);
	return {
		open: steps.filter((s) => !folds(s)),
		done: steps.filter(folds),
		proofs: [...left.values()]
	};
}

export const resultOf = (gate: Gate, checks: IntentChecks | undefined) =>
	checks?.own.find((r) => r.gate === gate.id);

/**
 * A proof's one state. `pass` is live's word for today's version of the check, the one the progress
 * counts; a pass of an older version is shown as outdated, never as passed.
 */
export function stateOf(gate: Gate, checks: IntentChecks | undefined) {
	if (gate.pass === true) return 'passed';
	const result = resultOf(gate, checks);
	if (!result) return 'open';
	return result.passed ? 'outdated' : 'failed';
}
export type ProofState = ReturnType<typeof stateOf>;

export const STATE_WORD: Record<ProofState, string> = {
	open: 'not checked yet',
	passed: 'passed',
	failed: 'failed',
	outdated: 'passed, check changed since'
};

/** Why a check failed, in plain words. */
export function reasonOf(r: CheckResult) {
	if (r.value === null) return 'No value was measured.';
	if (r.runner !== 'metric') return 'The test did not pass.';
	const best =
		r.baseline === null ? '' : ` The best so far is ${r.baseline}, and it may not get worse.`;
	return `Measured ${r.value}, allowed ${r.rule}.${best}`;
}

const when = (at: string | null) => (at ? `, ${stamp(at)} UTC` : '');

/** The one line about every check that is not the intent's own. */
export function generalLine(checks: IntentChecks | undefined, running = false) {
	if (!checks?.total) return 'The general checks run during verification';
	const { total, state, failed, at } = checks;
	if (state === 'waiting')
		return running
			? `${total} general checks are running`
			: `All ${total} general checks run during verification`;
	return failed.length
		? `${failed.length} of ${total} general checks failed${when(at)}`
		: `All ${total} general checks passed${when(at)}`;
}
