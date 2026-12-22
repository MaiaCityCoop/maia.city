// A flow told as a round trip. Each actor kind declares its story next to its states: who acts
// (lanes, one per party: the person, Live, a cloud worker, GitHub, a mail or post provider), the
// steps in time order (one plain sentence each, at most five words of detail), what starts each step
// (a person's act, an event, a schedule), the loops back, and which of the actor's states each step
// stands for, so the step carries its live numbers and a subject's route lights it. The operation,
// the outbox and the adapter are plumbing: a step names the adapter it goes through (via) and the
// view shows it as a note on that step, never as a box of the flow. A step no actor state backs yet
// (the PR and release side) is drawn from what the trace records and marked so.
import type { AdapterName } from '../outbox';

/** What starts a step: a person's act, an event, or the kind's schedule (its tick). */
export type When = { person: string } | { event: string } | { schedule: true };

export type Step = {
	/** Unique in its story; loops and after name steps by it. */
	id: string;
	/** The party that acts: one of the story's lanes. */
	lane: string;
	/** One plain sentence: who does what. */
	title: string;
	/** At most five words more. */
	detail?: string;
	/**
	 * The steps it follows; the previous step when left out, none ([]) for a start of its own. Two
	 * steps after one are a branch; one step after two is where they meet.
	 */
	after?: string[];
	/** What starts it: the label of the arrow into it. */
	when: When;
	/** The actor's states this step stands for; none for a step only the trace records. */
	states?: string[];
	/** The adapter its effect goes through: shown as a note with the adapter's budget. */
	via?: AdapterName;
};
/** A way back: a red check to a fix round, a stall to a relaunch. */
export type Loop = { from: string; to: string; label: string };
export type Story = { summary: string; lanes: string[]; steps: Step[]; loops?: Loop[] };

/** The words of a step's detail: at most five. */
export const DETAIL_WORDS = 5;

/** What is wrong with a kind's story against its declaration; empty when it holds. */
export function storyFaults(
	a: { kind: string; states: string[]; effects: readonly string[]; tick?: unknown },
	s: Story
): string[] {
	const faults: string[] = [];
	const ids = new Set<string>();
	const lanes = new Set(s.lanes);
	if (!s.summary.trim()) faults.push('no summary');
	if (!s.steps.length) faults.push('no steps');
	s.steps.forEach((step, i) => {
		const at = `step ${step.id}`;
		if (ids.has(step.id)) faults.push(`${at}: named twice`);
		if (!lanes.has(step.lane)) faults.push(`${at}: lane ${step.lane} is not declared`);
		for (const f of step.after ?? [])
			if (!ids.has(f)) faults.push(`${at}: follows ${f}, which is not an earlier step`);
		if (i === 0 && step.after?.length) faults.push(`${at}: the first step follows nothing`);
		if ((step.detail ?? '').split(/\s+/).filter(Boolean).length > DETAIL_WORDS)
			faults.push(`${at}: detail is more than ${DETAIL_WORDS} words`);
		if ('schedule' in step.when && !a.tick)
			faults.push(`${at}: a schedule, but the kind never ticks`);
		for (const st of step.states ?? [])
			if (!a.states.includes(st)) faults.push(`${at}: state ${st} is not declared`);
		if (step.via && !a.effects.includes(step.via))
			faults.push(`${at}: goes through ${step.via}, which is not one of its effects`);
		ids.add(step.id);
	});
	for (const st of a.states)
		if (!s.steps.some((step) => step.states?.includes(st)))
			faults.push(`state ${st} is in no step`);
	for (const l of s.lanes)
		if (!s.steps.some((step) => step.lane === l)) faults.push(`lane ${l} has no step`);
	const order = s.steps.map((step) => step.id);
	for (const l of s.loops ?? []) {
		const [f, t] = [order.indexOf(l.from), order.indexOf(l.to)];
		if (f < 0 || t < 0) faults.push(`loop ${l.from} -> ${l.to}: names an unknown step`);
		else if (t > f) faults.push(`loop ${l.from} -> ${l.to}: goes forward, not back`);
	}
	return faults.map((f) => `actor ${a.kind}: story: ${f}`);
}
