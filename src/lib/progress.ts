// I-87: one progress number per intent, the same on the board card and the detail circle:
// (green gates + done todos) / (all gates + all todos). Gates are the intent's own (required) ones.

import { passes, type Proof } from './done-when';
import type { IntentChecks } from '../../api/shared';

export type Counts = { gates: number; green: number; todos: number; done: number };

/** Progress between 0 and 1; an intent with nothing to do yet is at 0. */
export function progress(c: Counts): number {
	const all = c.gates + c.todos;
	return all ? (c.green + c.done) / all : 0;
}

/**
 * The counts of an intent as intent.get returns it. A gate counts as green by the same test as its
 * line in the Done when list (I-487), so the number and the list agree.
 */
export function countsOf(i: {
	gates: Proof[];
	todos: { done: boolean }[];
	checks?: IntentChecks;
}): Counts {
	const own = i.gates.filter((g) => g.required);
	return {
		gates: own.length,
		green: own.filter((g) => passes(g, i.checks)).length,
		todos: i.todos.length,
		done: i.todos.filter((t) => t.done).length
	};
}
