// I-212, I-223: plays one play of the rule-eval set (api/evals/rule-set.ts) through ask(). The task
// is played by an agent with the eval prompt, a small set of stand-in tools that answer from the
// task, and either the rule as context or nothing. Live's outbox runs it for the rule-evals actor
// (an `evals` write), so only live, which holds the model's key, plays the set.
import type { Database } from '../adapters';
import { type AiGateway, type AiMessage, type ToolDef, ask, budget, costOf } from '../ai';
import { config } from '../config';
import { OpError } from '../ops/registry';
import { PROMPTS } from '../prompts';
import { type Call, checkTask, type Play, type RuleSet, type Task } from './rule-set';

const tool = (name: string, description: string): ToolDef => ({
	type: 'function',
	function: { name, description, parameters: { type: 'object', additionalProperties: true } }
});
/** Stand-ins for what a worker can do; the names are what the tasks check. */
export const TOOLS: ToolDef[] = [
	tool('intent_get', 'Read an intent: { intent }.'),
	tool('intent_update', 'Change an intent: { intent, title?, goal?, research? }.'),
	tool('intent_move', 'Move an intent to another state: { intent, state }.'),
	tool('trace_append', "Write a record to an intent's trace: { intent, kind, title, summary }."),
	tool('brain_capture', 'Keep a lasting lesson or decision in the shared brain: { text, impact }.'),
	tool('brain_handoff', 'Leave where things stand for the next session: { project, text }.'),
	tool('shell', 'Run a shell command in the repository: { command }.'),
	tool('edit_file', 'Write a file: { path, content }.')
];

const parse = (s: string): Record<string, unknown> => {
	try {
		const v: unknown = JSON.parse(s);
		return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
	} catch {
		return {}; // arguments that are not JSON match no pattern, as an agent's bad call would
	}
};

/**
 * One play of a task: at most the ruleEval budget's steps; every tool call the agent made, and the
 * tokens and USD it spent. An agent that runs out of its budget stops where it is.
 */
export async function play(gateway: AiGateway, t: Task, rule: string | null, db: Database) {
	const limit = budget(config.ai.budgets.ruleEval);
	const messages: AiMessage[] = [{ role: 'user', content: t.task }];
	const calls: Call[] = [];
	let cost = 0;
	while (limit.spent.steps < limit.steps) {
		const answer = await ask({
			db,
			gateway,
			prompt: PROMPTS.evalAgent,
			context: rule ?? undefined,
			messages,
			tools: TOOLS,
			budget: limit
		}).catch((e: unknown) => {
			if (e instanceof OpError && e.message === 'ai_budget') return null;
			throw e;
		});
		if (!answer) break;
		if (answer.usage) cost += costOf(answer.model ?? null, answer.usage) ?? 0;
		const { message } = answer;
		messages.push(message);
		if (!message.tool_calls?.length) break;
		for (const c of message.tool_calls) {
			calls.push({ tool: c.function.name, args: parse(c.function.arguments) });
			const reply = t.answers?.[c.function.name] ?? { ok: true };
			messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(reply) });
		}
	}
	return { calls, tokens: limit.spent.tokens, cost };
}

/** What a play answers the actor: whether its task passed, and what it cost. */
export async function playOne(gateway: AiGateway, s: RuleSet, p: Play, db: Database) {
	const rule = s.rules.find((r) => r.gate === p.gate);
	const task = rule?.tasks[p.task];
	if (!rule || !task) throw new Error(`no play ${p.id} in set ${s.version}`);
	const { calls, tokens, cost } = await play(gateway, task, p.rule ? rule.text : null, db);
	return { id: p.id, passed: checkTask(task, calls), tokens, cost };
}
