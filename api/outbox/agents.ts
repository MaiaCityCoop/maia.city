// I-459: the record of what was handed to an agent. A row here is the one reservation of a start, and
// is kept. No drain ever sends it: only the decision that wrote the row asks for the session, once
// (api/ops/delegate.ts), so neither the schedule nor a retry can start anything.
import { adapter } from './adapter';

export type AgentWrite =
	/** Live asks a service for one session. session: the one that took the task. */
	| { kind: 'start'; intent: string; agent: string; n: number; note?: string; session?: string }
	/** A running session is told. */
	| { kind: 'tell'; intent: string; agent: string; n: number; note?: string; session: string }
	/** Addresses one inbox message to one session (api/ops/letters.ts). */
	| { kind: 'letter'; message: string; session: string };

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
		letter: { keep: true, key: (w) => `letter:${w.message}`, deliver: never }
	}
});
