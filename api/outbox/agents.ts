// I-459: the record of what was handed to an agent. A row here is the one reservation of a start, and
// is kept. No drain ever sends it. A person's decision asks for its session at once, and live asks for
// the review and the repair that decision covers (api/ops/starts.ts), each row once.
import { adapter } from './adapter';

export type AgentWrite =
	/** Live asks a service for one session. session: the one that took the task. */
	| {
			kind: 'start';
			intent: string;
			agent: string;
			n: number;
			note?: string;
			session?: string;
			/** I-462: live hands findings back; I-484: a person's answer reaches a new worker. */
			purpose?: 'repair' | 'answer';
			/** The READY that was sent back, or the question that was answered. */
			of?: string;
	  }
	/** I-462: a review of one READY (of) at its head. session: the reviewer it is bound to. */
	| {
			kind: 'review';
			intent: string;
			agent: string;
			n: number;
			of: string;
			head: string;
			session?: string;
	  }
	/** A running session is told. */
	| { kind: 'tell'; intent: string; agent: string; n: number; note?: string; session: string }
	/** Addresses one inbox message to one session (api/ops/letters.ts). */
	| { kind: 'letter'; message: string; session: string; of?: string };

const never = async () => {
	throw new Error('Only the decision that delegates hands an intent to an agent');
};
const byIntent = (w: { intent: string; n: number }) => `agent:${w.intent}#${w.n}`;

export const agents = adapter<AgentWrite>({
	budget: { perMinute: 0, perHour: 0 },
	reachable: () => false,
	kinds: {
		start: { keep: true, key: byIntent, deliver: never },
		tell: { keep: true, key: byIntent, deliver: never },
		review: { keep: true, key: (w) => `review:${w.of}#${w.n}`, deliver: never },
		letter: { keep: true, key: (w) => `letter:${w.message}`, deliver: never }
	}
});
