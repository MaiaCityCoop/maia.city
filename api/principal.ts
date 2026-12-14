// I-308: who acts for a door from outside (a webhook, a scheduled job, a public read, the account
// system, the gate runner): no person, no role, in no group (api/access), so granted nothing. The one
// way to build such a principal; no route or op writes a User by hand.
import type { System, User } from './identity';

const SYSTEM: System = 'system';

export const systemPrincipal = (id: string, name: string, agent = false): User => ({
	id,
	name,
	role: SYSTEM,
	liveRole: SYSTEM,
	agent
});

/**
 * I-462: live itself, for the steps it takes on a finished intent (api/ops/self-drive.ts). It holds
 * no capability and runs no op: the steps are live's own code, and their records say Live.
 */
export const LIVE = systemPrincipal('live', 'Live');

/**
 * What an agent is called in records: its proven name, else what it calls itself (I-443); null for
 * one that says nothing. Never a question of access.
 */
export const agentName = (user: User): string | null => user.client ?? user.label ?? null;

/**
 * Whoever wrote to her, as avenMAIA acts for them. For a person: a session per turn, and words, what
 * they just wrote. An agent that writes to her stays that agent's session and gives no person's
 * words, so every rule that stops the agent stops her too (I-443).
 */
export const asMaia = (user: User, words = ''): User => ({
	...user,
	agent: true,
	client: 'avenMAIA',
	session: user.agent ? user.session : `avenmaia-${crypto.randomUUID()}`,
	words: user.agent ? undefined : words
});
