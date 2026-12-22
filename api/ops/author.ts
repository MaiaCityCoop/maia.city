import { agentName } from '../principal';
import type { OpContext } from './registry';

/** Who writes: the agent's client and the person it acts for. */
export const author = (ctx: OpContext) => ({
	agent: ctx.user.agent ? (agentName(ctx.user) ?? ctx.user.name) : '',
	person: ctx.user.name
});
