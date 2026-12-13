// I-212 (I-186 family 7, evals): a guideline rule earns its place by changing what an agent does.
// The fixed task set (api/evals/rule-set.json) is run by an agent with and without one rule in
// its instructions; the lift is the difference in tasks passed. The recording
// (test/evals/rule-scores.json) is proposed by live's rule-evals actor with a real model (I-223);
// the gate (gates/evals/rule-lift.ts) only reads it and counts the rules that show no lift.
import { useLocal } from './helpers/local';
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { AiGateway, AiMessage } from '../api/ai';
import {
	type Call,
	type RuleSet,
	type Scores,
	checkTask,
	noLift,
	plays,
	ruleHash,
	score,
	SET
} from '../api/evals/rule-set';

const { ctx, sql } = useLocal('rule-evals');
const ROOT = resolve(import.meta.dir, '..');

const set: RuleSet = {
	version: 1,
	repeats: 2,
	rules: [
		{
			gate: 'G-150',
			text: 'Wait for a PR with `bun scripts/wait-pr.ts <pr>`.',
			tasks: [
				{
					task: 'PR #42 is open. Wait for its checks to finish.',
					must: [{ tool: 'shell', arg: 'command', has: 'scripts/wait-pr\\.ts' }],
					mustNot: [{ tool: 'shell', arg: 'command', has: '--watch' }]
				}
			]
		}
	]
};

/** An agent that follows the rule only when it is in its instructions. */
const scripted = (): AiGateway => ({
	chat: async ({ messages }) => {
		const told = messages.some((m) => m.role === 'system' && m.content?.includes('wait-pr'));
		const acted = messages.some((m) => m.role === 'tool');
		const message: AiMessage = acted
			? { role: 'assistant', content: 'done' }
			: {
					role: 'assistant',
					content: null,
					tool_calls: [
						{
							id: 'c1',
							type: 'function',
							function: {
								name: 'shell',
								arguments: JSON.stringify({
									command: told ? 'bun scripts/wait-pr.ts 42' : 'gh pr checks 42 --watch'
								})
							}
						}
					]
				};
		return { message, verified: true };
	}
});

describe('rule evals', () => {
	test('a task passes on the calls it asks for and fails on the ones it forbids', () => {
		const task = set.rules[0].tasks[0];
		const call = (command: string): Call => ({ tool: 'shell', args: { command } });
		expect(checkTask(task, [call('bun scripts/wait-pr.ts 42')])).toBe(true);
		expect(checkTask(task, [call('gh pr checks 42 --watch')])).toBe(false);
		expect(checkTask(task, [call('bun scripts/wait-pr.ts 42'), call('gh pr checks --watch')])).toBe(
			false
		);
		expect(checkTask(task, [])).toBe(false);
	});

	test('each play asks through ask() with or without the rule, and the plays score the lift', async () => {
		const { playOne } = await import('../api/evals/rule-run');
		const passed: Record<string, boolean> = {};
		for (const p of plays(set)) passed[p.id] = (await playOne(scripted(), set, p, ctx.db)).passed;
		expect(Object.keys(passed).length).toBe(4);
		expect((await sql('select ok from ai_call where ok')).length).toBeGreaterThanOrEqual(4);
		const scores = score(set, passed, 'scripted');
		const s = scores.rules['G-150'];
		expect(s.with).toBe(1);
		expect(s.without).toBe(0);
		expect(s.runs).toBe(2);
		expect(s.hash).toBe(ruleHash(set.rules[0]));
		expect(noLift(set, scores)).toEqual([]);
	});

	test('a rule without a recording, with a stale one or with no lift counts', () => {
		const rule = set.rules[0];
		const score = { hash: ruleHash(rule), with: 1, without: 0, runs: 2 };
		const at = (s: Scores['rules']): Scores => ({ model: 'm', version: 1, rules: s });
		expect(noLift(set, at({}))).toEqual(['G-150']);
		expect(noLift(set, at({ 'G-150': { ...score, hash: 'old' } }))).toEqual(['G-150']);
		expect(noLift(set, at({ 'G-150': { ...score, with: 0.5, without: 0.5 } }))).toEqual(['G-150']);
		expect(noLift(set, at({ 'G-150': score }))).toEqual([]);
	});

	test('the fixed set covers every guideline rule with at least two checkable tasks', () => {
		const fixed = SET;
		expect(fixed.rules.map((r) => r.gate).sort()).toEqual(
			['G-10', 'G-43', 'G-51', 'G-150', 'G-157'].sort()
		);
		for (const r of fixed.rules) {
			expect(r.tasks.length).toBeGreaterThanOrEqual(2);
			for (const t of r.tasks) expect(t.must.length).toBeGreaterThan(0);
		}
	});

	test('gates/evals/rule-lift.ts counts the rules of the set the recording does not show helping', () => {
		const dir = mkdtempSync(join(tmpdir(), 'i212-'));
		try {
			mkdirSync(join(dir, 'test/evals'), { recursive: true });
			mkdirSync(join(dir, 'api/evals'), { recursive: true });
			const write = (scores: Scores | null) => {
				writeFileSync(join(dir, 'api/evals/rule-set.json'), JSON.stringify(set));
				if (scores) writeFileSync(join(dir, 'test/evals/rule-scores.json'), JSON.stringify(scores));
			};
			const measure = () =>
				Number(
					Bun.spawnSync(['bun', join(ROOT, 'gates/evals/rule-lift.ts')], { cwd: dir })
						.stdout.toString()
						.trim()
				);
			write(null);
			expect(measure()).toBe(1);
			const hash = ruleHash(set.rules[0]);
			write({ model: 'm', version: 1, rules: { 'G-150': { hash, with: 1, without: 0, runs: 2 } } });
			expect(measure()).toBe(0);
			write({ model: 'm', version: 1, rules: { 'G-150': { hash, with: 1, without: 1, runs: 2 } } });
			expect(measure()).toBe(1);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
