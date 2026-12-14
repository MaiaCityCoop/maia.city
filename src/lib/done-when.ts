// I-463: the one list that says when an intent is done. DoneWhen.svelte only draws it.
import { stamp } from './format';
import type { CheckResult, IntentChecks } from '../../api/shared';

/** A todo as the list needs it; `proofs` are the gates that prove it, by id. */
export type Todo = {
	id: string;
	title: string;
	done: boolean;
	dropped?: string | null;
	proofs?: string[];
};
/** A gate as the list needs it. */
export type Proof = {
	id: string;
	name: string;
	title: string;
	description: string;
	required: boolean;
	pass: boolean | null;
	state?: string;
};

/** A short list is shown whole; a longer one folds its finished steps. */
const WHOLE = 6;
type Step = { todo: Todo; proofs: Proof[] };

/**
 * Todos in order, each followed by its proofs; a proof stands once. A required gate linked to no
 * todo proves no step (it may only satisfy the definition), so it is handed out apart.
 */
export function doneWhen(todos: Todo[], gates: Proof[], checks?: IntentChecks) {
	const left = new Map(gates.filter((g) => g.required).map((g) => [g.id, g]));
	const steps = todos.map((todo): Step => {
		const proofs = (todo.proofs ?? []).flatMap((id) => left.get(id) ?? []);
		for (const p of proofs) left.delete(p.id);
		return { todo, proofs };
	});
	const folds = (s: Step) =>
		todos.length > WHOLE &&
		s.todo.done &&
		!s.todo.dropped &&
		s.proofs.every((p) => passes(p, checks));
	return {
		open: steps.filter((s) => !folds(s)),
		done: steps.filter(folds),
		unlinked: [...left.values()]
	};
}

export const resultOf = (gate: Proof, checks: IntentChecks | undefined) =>
	checks?.own.find((r) => r.gate === gate.id);

/**
 * A proof's one state (I-487). It passed when live says so for the version in force (`pass`), or
 * when verifying this very commit passed the version in question now: the intent's own proposal,
 * which comes into force only with its release. A pass of a version replaced since needs a new
 * check; it is never called a pass.
 */
export function stateOf(gate: Proof, checks: IntentChecks | undefined) {
	if (gate.pass === true) return 'passed';
	const result = resultOf(gate, checks);
	if (!result) return gate.state === 'retired' ? 'retired' : 'open';
	if (!result.passed) return 'failed';
	return result.current === true ? 'passed' : 'outdated';
}
export type ProofState = ReturnType<typeof stateOf>;

/** The one test of a pass: the list, its folding and the page's progress number all ask it. */
export const passes = (gate: Proof, checks: IntentChecks | undefined) =>
	stateOf(gate, checks) === 'passed';

export const STATE_WORD: Record<ProofState, string> = {
	open: 'Not checked yet',
	passed: 'Passed',
	failed: 'Failed',
	outdated: 'Needs a new check',
	retired: 'Retired, no longer checked'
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
	const { total, state, failures, at } = checks;
	if (state === 'waiting')
		return running
			? `${total} general checks are running`
			: `All ${total} general checks run during verification`;
	return failures
		? `${failures} of ${total} general checks failed${when(at)}`
		: `All ${total} general checks passed${when(at)}`;
}
