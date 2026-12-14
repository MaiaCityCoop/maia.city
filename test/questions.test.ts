// I-459: an agent's question makes its whole round trip through the board. A person answers it.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { actors, useLocal } from './helpers/local';

const local = useLocal('questions');
const { ctx, run, sql } = local;
const as = (session: string, client = 'Claude Code'): User => ({
	...actors.agent,
	client,
	session
});
const asker = as('asking-session');
const other = as('other-session');

const call = async (user: User) => {
	const { executeOps } = await import('../api/agent-tools');
	const r = await executeOps(user, [{ op: 'intent.list', input: { limit: 1 } }], ctx);
	return (r as { board?: { messages: { body: string }[] }[] }).board?.flatMap((b) =>
		b.messages.map((m) => m.body)
	);
};
async function asked(question: string, more = {}) {
	const { id } = await run('intent.create', { title: 'Asks' });
	await run('intent.claim', { intent: id }, asker);
	await run('intent.ask', { intent: id, question, ...more }, asker);
	return id as string;
}
const get = (intent: string) => run('intent.get', { intent });
const live = async (id: string) => {
	const { QUESTIONS_SQL } = await import('../api/ops/questions');
	return (await sql(QUESTIONS_SQL)).filter((q) => q.intent_id === id);
};

test('the board says who asks, since when, and which answers they suggest', async () => {
	const answers = ['Keep both', 'Drop the old one'];
	const id = await asked('Which column?', { answers, recommended: 'Drop the old one' });
	const [row] = await live(id);
	expect(row).toMatchObject({
		question: 'Which column?',
		agent: 'Claude Code',
		actor: 'Ada',
		session: 'asking-s',
		answers,
		recommended: 'Drop the old one'
	});
	expect(Date.now() - new Date(row.at).getTime()).toBeLessThan(60_000);
	expect((await get(id)).asked).toEqual(row);
	const { QUESTIONS_SQL } = await import('../api/ops/questions');
	expect(QUESTIONS_SQL).not.toMatch(/\bnow\(|delivery\./);

	const bad = (more: object) => run('intent.ask', { intent: id, question: 'x', ...more }, asker);
	await expect(bad({ answers: ['1', '2', '3', '4', '5'] })).rejects.toThrow('bad_input');
	await expect(bad({ answers: ['1'], recommended: '2' })).rejects.toThrow('one of answers');
	// One asked before there were suggestions can still be answered.
	await sql('update trace set data=null where id=$1', [row.id]);
	const [old] = await live(id);
	expect(old).toMatchObject({ id: row.id, question: 'Which column?', answers: null });
	await run('intent.decide', { intent: id, decision: 'Both', question: old.id });
	await call(asker);
});

test("a person's answer is traced with name and question, and reaches the asker once", async () => {
	const id = await asked('Ship it today?', { answers: ['Yes', 'No'] });
	const [{ id: question }] = await live(id);
	await run('intent.decide', { intent: id, decision: 'Yes', question });
	const { trace, needs_decision, asked: open } = await get(id);
	expect([needs_decision, open]).toEqual([null, null]);
	expect(trace[0]).toMatchObject({
		kind: 'decided',
		title: 'Decided: Yes',
		description: 'Ada, to: Ship it today?',
		actor: 'Ada',
		agent: null,
		data: { to: question, question: 'Ship it today?', decision: 'Yes', by: 'Ada' }
	});
	expect(await call(other)).toBeUndefined();
	expect(await call(asker)).toEqual(['Answer to "Ship it today?": Yes (Ada). It signs nothing.']);
	expect(await call(asker)).toBeUndefined();
});

test('an asker that let the intent go still gets the answer, and the next holder does not', async () => {
	const id = await asked('Go on?');
	const { claim } = await run('intent.claim', { intent: id }, asker);
	await run('intent.release', { intent: id, token: claim.token }, asker);
	await run('intent.claim', { intent: id }, other);
	const [{ id: question }] = await live(id);
	await run('intent.decide', { intent: id, decision: 'Go', question });
	expect(await call(other)).toBeUndefined();
	expect(await call(asker)).toEqual([expect.stringContaining('": Go (Ada)')]);
});

test('an answered or changed question is refused in plain words', async () => {
	const id = await asked('First?');
	const [{ id: first }] = await live(id);
	await run('intent.ask', { intent: id, question: 'Second?' }, asker);
	const answer = (question?: string) =>
		run('intent.decide', { intent: id, decision: 'Yes', question });
	await expect(answer()).rejects.toThrow('which_question: say which question this answers');
	await expect(answer(first)).rejects.toThrow('changed: the question changed meanwhile');
	expect((await get(id)).needs_decision).toBe('Second?');
	const [{ id: second }] = await live(id);
	const both = await Promise.allSettled([answer(second), answer(second)]);
	expect(both.map((b) => b.status).sort()).toEqual(['fulfilled', 'rejected']);
	await expect(answer(second)).rejects.toThrow('answered: this question is no longer open');
	expect(await call(asker)).toHaveLength(1);
});

test('no agent answers a question, and none can claim to relay', async () => {
	const id = await asked('Loosen it?');
	const [{ id: question }] = await live(id);
	const decide = (user: User, relay?: boolean) =>
		run('intent.decide', { intent: id, decision: 'No', relay, question }, user);
	// A client that calls itself avenMAIA is an agent like any other.
	for (const user of [asker, other, as('avenmaia-1', 'avenMAIA'), { ...asker, session: null }])
		for (const relay of [undefined, true])
			await expect(decide(user, relay)).rejects.toThrow(
				'person_only: a person answers this question on the board, not an agent'
			);
	await expect(decide(actors.traveler)).rejects.toThrow('forbidden');
	expect((await get(id)).needs_decision).toBe('Loosen it?');
});

test('avenMAIA passes on only what the person wrote to her in that turn', async () => {
	const { provide } = local;
	const chat = async (message: string, decision: string, relay = true, by?: User) => {
		const id = await asked(`Loosen ${message}?`);
		const [{ id: question }] = await live(id);
		const call = { op: 'intent.decide', input: { intent: id, decision, relay, question } };
		const replies = [
			{
				content: null,
				tool_calls: [
					{
						id: 'c1',
						type: 'function',
						function: { name: 'execute', arguments: JSON.stringify({ calls: [call] }) }
					}
				]
			},
			{ content: 'Passed on.' }
		];
		provide('ai', {
			chat: async () => ({
				message: { role: 'assistant', ...replies.shift()! },
				verified: true,
				receiptId: null
			})
		} as never);
		await run('maia.chat', { message }, by);
		provide('ai', null as never);
		return get(id);
	};
	for (const [message, decision, relay] of [
		['What is open?', 'No', true],
		['I know nothing about it', 'No', true],
		['No, leave it', 'No', false]
	] as const)
		expect((await chat(message, decision, relay)).needs_decision, message).not.toBeNull();
	// What an agent writes to her is the agent's word, however it is put: she is no way around a person.
	for (const by of [asker, other])
		expect((await chat('No, leave it', 'No, leave it', true, by)).needs_decision).not.toBeNull();
	const told = await chat('Tell them: no, leave it.', 'No, leave it');
	expect(told.needs_decision).toBeNull();
	expect(told.trace[0]).toMatchObject({
		title: 'Decided (relayed): No, leave it',
		description: 'Ada, relayed by avenMAIA, to: Loosen Tell them: no, leave it.?',
		agent: 'avenMAIA'
	});
	expect(await call(asker)).toEqual([expect.stringContaining('(Ada, relayed by avenMAIA)')]);
});

test('an agent that talks to avenMAIA still gets the answer to its question', async () => {
	const id = await asked('Blue or red?');
	const [{ id: question }] = await live(id);
	await run('intent.decide', { intent: id, decision: 'Blue', question });
	const replies = [
		{
			content: null,
			tool_calls: [
				{
					id: 'c1',
					type: 'function',
					function: {
						name: 'execute',
						arguments: JSON.stringify({ calls: [{ op: 'intent.list', input: { limit: 1 } }] })
					}
				}
			]
		},
		{ content: 'Hello.' }
	];
	local.provide('ai', {
		chat: async () => ({
			message: { role: 'assistant', ...replies.shift()! },
			verified: true,
			receiptId: null
		})
	} as never);
	await run('maia.chat', { message: 'Hi' }, asker);
	local.provide('ai', null as never);
	expect(await call(asker)).toEqual([expect.stringContaining('Blue')]);
});

test('the card and the intent page answer with one tap or a few words', async () => {
	const read = (f: string) => readFileSync(`src/lib/${f}.svelte`, 'utf8');
	for (const view of ['IntentBoard', 'IntentDetail']) expect(read(view)).toContain('<Question');
	const { compile } = await import('svelte/compiler');
	const { warnings } = compile(read('Question'), { generate: 'server' });
	expect(warnings).toEqual([]);
	const question = read('Question');
	// Words for one question never reach the next: the box is made anew for each, and one record
	// gives its text, its answers and the id that is sent.
	expect(question).toContain('question: asked.id');
	expect(question).toContain('{asked.question}');
	for (const view of ['IntentBoard', 'IntentDetail'])
		expect(read(view)).toMatch(/\{#key [^}]*\.id\}\s*<Question/);
	// The recommended answer comes first, and a finger can hit each.
	expect(question).toMatch(/toSorted\([\s\S]*recommended/);
	expect(question).toContain('min-height: 2.75rem');
	expect(question).toContain('<AnswerField');
	expect(read('AnswerField').match(/<input\b/g)).toHaveLength(1);
});
