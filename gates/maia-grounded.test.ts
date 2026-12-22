import type { AiMessage } from '../api/ai';
// I-55: avenMAIA never claims an action she did not run. Seen 2026-12-07: a request got
// "Done ... all delegated [tools used: execute ok]" with no call made, because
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
const {
	provide,
	sql,
	run: runOp
} = useLocal('gate-grounded', {
	as: admin,
	env: { REDPILL_API_KEY: 'rp-test' }
});

type Msg = { role: string; content: string | null };
const CLAIM = 'Done, all three are saved.\n\n[tools used: search ok, execute ok]';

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
	// I-85: a claim with no call is asked again once; she claims again, and nothing changed.
	const { out } = await chat('remember it', [
		{ role: 'assistant', content: CLAIM },
		{ role: 'assistant', content: CLAIM }
	]);
	expect(out.changes).toEqual([]);
	expect(out.note).toBe('Nothing was changed.');
	expect(out.reply).not.toMatch(/tools used/i);
	expect(out.steps).toEqual([]);
	expect(await sql('SELECT 1 FROM artifact')).toEqual([]);
});

test('what changed is listed from the ops that ran', async () => {
	const calls = [
		{ op: 'artifact.list', input: { q: 'kiln' } },
		{
			op: 'artifact.add',
			input: {
				kind: 'other',
				title: 'Kiln fires at dawn',
				url: 'https://example.com/kiln-fires-at-dawn'
			}
		}
	];
	const { out } = await chat('remember it', [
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
		{ role: 'assistant', content: 'Saved.' }
	]);
	expect(out.changes).toEqual([expect.stringMatching(/^artifact\.add\b/)]);
	expect(out.note).toMatch(/^Changed: artifact\.add\b.*\.$/);
	expect(out.steps[0].changed).toEqual(out.changes);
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
	expect(sent[0].content).toMatch(/\d+\. Changed: artifact\.add\b/);
});

test('the chat shows what changed from the steps, not from her words', () => {
	const chatUi = readFileSync(new URL('../src/lib/MaiaChat.svelte', import.meta.url), 'utf8');
	expect(chatUi).toMatch(/changeLine\(m\.steps\)/);
	const calls = readFileSync(new URL('../src/lib/maia-calls.ts', import.meta.url), 'utf8');
	expect(calls).toMatch(/'Nothing was changed\.'/);
});
