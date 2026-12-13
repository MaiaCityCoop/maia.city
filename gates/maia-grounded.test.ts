import type { AiMessage } from '../api/ai';
// I-55: avenMAIA never claims an action she did not run. Seen 2026-12-07: "delegate intent 52,
// 51 and 50" got "Done ... all delegated [tools used: execute ok]" with no call made, because
// past answers carried that line in her own text. What changed now comes from the ops that ran.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const admin: User = {
	id: 'u-grounded',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
const { provide, run: runOp } = useLocal('gate-grounded', {
	as: admin,
	env: { REDPILL_API_KEY: 'rp-test' }
});

type Msg = { role: string; content: string | null };
const CLAIM = 'Done, I-50, I-51 and I-52 are delegated.\n\n[tools used: search ok, execute ok]';

/** The model answers with `turns` in order; returns her result and what the model was sent. */
async function chat(message: string, turns: AiMessage[]) {
	const seen: Msg[][] = [];
	let i = 0;
	provide('ai', {
		chat: async (o: { messages: Msg[] }) => (
			seen.push(structuredClone(o.messages)), { message: turns[i++], verified: true }
		)
	});
	const out = await runOp('maia.chat', { message }, admin);
	return { out, seen };
}

test('a claim with no call reads as nothing changed, without her fake tool record', async () => {
	const idea = await runOp('intent.create', { title: 'Not delegated' }, admin);
	// I-85: a claim with no call is asked again once; she claims again, and nothing changed.
	const { out } = await chat('delegate it', [
		{ role: 'assistant', content: CLAIM },
		{ role: 'assistant', content: CLAIM }
	]);
	expect(out.changes).toEqual([]);
	expect(out.note).toBe('Nothing was changed.');
	expect(out.reply).not.toMatch(/tools used/i);
	expect(out.steps).toEqual([]);
	expect((await runOp('intent.get', { intent: idea.id }, admin)).delegate_to).toBeNull();
});

test('what changed is listed from the ops that ran', async () => {
	const idea = await runOp('intent.create', { title: 'Delegate me' }, admin);
	const calls = [
		{ op: 'intent.get', input: { intent: idea.id } },
		{ op: 'intent.delegate', input: { intent: idea.id, to: 'claude' } }
	];
	const { out } = await chat('delegate it', [
		{
			role: 'assistant',
			content: null,
			tool_calls: [
				{
					id: 'c1',
					type: 'function',
					function: { name: 'execute', arguments: JSON.stringify({ calls }) }
				}
			]
		},
		{ role: 'assistant', content: 'Delegated.' }
	]);
	expect(out.changes).toEqual([`intent.delegate ${idea.id}`]);
	expect(out.note).toBe(`Changed: intent.delegate ${idea.id}.`);
	expect(out.steps[0].changed).toEqual([`intent.delegate ${idea.id}`]);
});

test('past turns reach the model without a tool record in her own text', async () => {
	const { seen } = await chat('and now?', [{ role: 'assistant', content: 'Nothing to do.' }]);
	const sent = seen[0];
	const hers = sent.filter((m) => m.role === 'assistant').map((m) => m.content ?? '');
	expect(hers.length).toBeGreaterThan(0);
	expect(hers.join('\n')).not.toMatch(/tools used/i);
	// What the ops changed reaches her in the system prompt, not as words of her own.
	expect(sent[0].role).toBe('system');
	expect(sent[0].content).toMatch(/from the ops that ran/);
	expect(sent[0].content).toMatch(/1\. Nothing was changed\./);
	expect(sent[0].content).toMatch(/\d+\. Changed: intent\.delegate /);
});

test('the chat shows what changed from the steps, not from her words', () => {
	const chatUi = readFileSync(new URL('../src/lib/MaiaChat.svelte', import.meta.url), 'utf8');
	expect(chatUi).toMatch(/changeLine\(m\.steps\)/);
	const calls = readFileSync(new URL('../src/lib/maia-calls.ts', import.meta.url), 'utf8');
	expect(calls).toMatch(/'Nothing was changed\.'/);
});
