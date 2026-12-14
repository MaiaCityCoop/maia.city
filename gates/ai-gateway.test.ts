// I-182 (rules 53, 54, 55, 57 and 59 of I-175): every chat goes through ask() in api/ai.ts. A
// structured answer is checked by its schema; a loop's steps and tokens are bounded before each
// call; avenMAIA cannot reach her own chat, so she cannot call herself; every prompt is a
// versioned entry whose text is locked by hash; each call is kept with its tokens, cost and time.
import { beforeAll, expect, test } from 'bun:test';
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { readFileSync } from 'node:fs';
import * as z from 'zod';
import { useLocal } from '../test/helpers/local';

type Any = any;
let ai: typeof import('../api/ai');
let prompts: typeof import('../api/prompts');
const { ctx, provide, run, sql, actors } = useLocal('gate-ai-gateway', {
	env: { REDPILL_API_KEY: 'rp-test' }
});
const admin = actors.admin;

beforeAll(async () => {
	ai = await import('../api/ai');
	prompts = await import('../api/prompts');
});

/** A gateway that answers `content` and counts its calls. */
const scripted = (answer: (n: number) => Any) => {
	const g = { calls: 0, chat: async () => answer(g.calls++) };
	return g;
};
const say = (content: string, more: Any = {}) => ({
	message: { role: 'assistant', content },
	verified: true,
	...more
});
const roomy = () => ai.budget({ steps: 10, tokens: 1_000_000 });

test('rule 53: a structured answer is parsed by its schema, or is null', async () => {
	const schema = z.object({ description: z.string().min(1), summary: z.string() });
	const base = { db: ctx.db, prompt: prompts.PROMPTS.artifactWrite, messages: [], schema };
	const good = scripted(() => say('Here: {"description": "A talk", "summary": "- one"}'));
	expect((await ai.ask({ ...base, gateway: good, budget: roomy() })).data).toEqual({
		description: 'A talk',
		summary: '- one'
	});
	for (const bad of ['no json', '{"description": ""}', '{"summary": "x"}']) {
		const g = scripted(() => say(bad));
		expect((await ai.ask({ ...base, gateway: g, budget: roomy() })).data).toBeNull();
	}
	const unverified = scripted(() => ({
		...say('{"description":"A","summary":""}'),
		verified: false
	}));
	expect((await ai.ask({ ...base, gateway: unverified, budget: roomy() })).data).toBeNull();
});

test('rules 54, 55: the budget refuses before the call, by steps and by tokens', async () => {
	const g = scripted(() => say('ok', { usage: { input: 100, output: 50 } }));
	const b = ai.budget({ steps: 2, tokens: 1_000_000 });
	const one = { db: ctx.db, gateway: g, prompt: prompts.PROMPTS.maiaRole, messages: [], budget: b };
	await ai.ask(one);
	await ai.ask(one);
	expect(b.spent).toEqual({ steps: 2, tokens: 300 });
	await expect(ai.ask(one)).rejects.toThrow('ai_budget');
	expect(g.calls).toBe(2);
	// A request bigger than what is left is not sent.
	const small = ai.budget({ steps: 5, tokens: 1_000 });
	const big = [{ role: 'user' as const, content: 'x'.repeat(8_000) }];
	await expect(
		ai.ask({
			db: ctx.db,
			gateway: g,
			prompt: prompts.PROMPTS.maiaRole,
			messages: big,
			budget: small
		})
	).rejects.toThrow('ai_budget');
	expect(g.calls).toBe(2);
});

test("rules 54, 55: avenMAIA's turn stops at its budget, whatever the model asks", async () => {
	const g = scripted((n) => ({
		message: {
			role: 'assistant',
			content: null,
			tool_calls: [
				{
					id: `c${n}`,
					type: 'function',
					function: { name: 'search', arguments: '{"query":"intent"}' }
				}
			]
		},
		verified: true
	}));
	provide('ai', g);
	const { STOPPED } = await import('../api/ops/maia');
	const r = await run('maia.chat', { message: 'search forever' });
	provide('ai', null);
	const { config } = await import('../api/config');
	expect(g.calls).toBe(config.ai.budgets.maiaTurn.steps);
	expect(r.reply).toBe(STOPPED);
	// She cannot call herself: her chat is not hers to run (capabilities, I-172).
	const asMaia = { ...admin, agent: true, client: 'avenMAIA', session: 'avenmaia-test' };
	await expect(run('maia.chat', { message: 'hi' }, asMaia)).rejects.toThrow();
});

test('rule 59: every call is kept with its prompt version, model, tokens, cost and time', async () => {
	await sql('DELETE FROM ai_call');
	const model = 'phala/qwen4-35b-a3b-uncensored';
	const g = scripted(() => say('fine', { model, usage: { input: 1_000_000, output: 1_000_000 } }));
	await ai.ask({
		db: ctx.db,
		gateway: g,
		prompt: prompts.PROMPTS.maiaRole,
		messages: [],
		budget: roomy()
	});
	const failing = { chat: async () => Promise.reject(new Error('model gone')) };
	await expect(
		ai.ask({
			db: ctx.db,
			gateway: failing,
			prompt: prompts.PROMPTS.artifactWrite,
			messages: [],
			budget: roomy()
		})
	).rejects.toThrow('model gone');
	const rows = await sql('SELECT * FROM ai_call ORDER BY at, prompt');
	expect(rows).toHaveLength(2);
	const [kept, failed] = [rows.find((r) => r.ok), rows.find((r) => !r.ok)];
	expect(kept).toMatchObject({
		prompt: prompts.promptTag(prompts.PROMPTS.maiaRole),
		model,
		input_tokens: 1_000_000,
		verified: true
	});
	expect(Number(kept.cost_usd)).toBeCloseTo(0.42, 6);
	expect(kept.ms).toBeGreaterThanOrEqual(0);
	expect(failed).toMatchObject({
		prompt: 'artifact.write@1',
		ok: false,
		model: null,
		error: 'model gone'
	});
	expect(failed.input_tokens).toBeGreaterThan(0);
});

test('rule 57: every prompt has an id and version, and its text is locked to that version', () => {
	const lock = JSON.parse(readFileSync('test/golden/prompts.json', 'utf8')) as Record<
		string,
		string
	>;
	const tags = Object.values(prompts.PROMPTS).map(prompts.promptTag);
	expect(new Set(tags).size).toBe(tags.length);
	for (const p of Object.values(prompts.PROMPTS)) {
		expect(p.id).toMatch(/^[a-z]+(\.[a-z-]+)+$/);
		expect(p.version).toBeGreaterThan(0);
		const hash = bytesToHex(blake3(new TextEncoder().encode(p.text)));
		// A changed text needs a new version: add its line, keep the old ones.
		expect({ [prompts.promptTag(p)]: lock[prompts.promptTag(p)] }).toEqual({
			[prompts.promptTag(p)]: hash
		});
	}
});
