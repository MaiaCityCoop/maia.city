import type { AiMessage } from '../api/ai';
// I-85: avenMAIA cannot say "Done" unless the change happened. Seen 2026-12-08: a request got
// 'Done. ... is moved' with no call made. A claim with no change behind it is withdrawn, she is
// asked again with a tool required, and if still nothing changed the admin is told so. Past false
// claims stop reaching her as her own words.
import { expect, test } from 'bun:test';
import { claimsAction } from '../api/maia-ground';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-honest', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const {
	provide,
	run: runOp,
	sql
} = useLocal('gate-honest', {
	as: admin,
	env: { REDPILL_API_KEY: 'rp-test' }
});

type Msg = { role: string; content: string | null };
type Sent = { messages: Msg[]; toolChoice?: string };

/** The model answers with `turns` in order; returns her result and every request it got. */
async function chat(message: string, turns: AiMessage[]) {
	const seen: Sent[] = [];
	const events: string[] = [];
	let i = 0;
	provide('ai', {
		chat: async (o: Sent) => (
			seen.push(structuredClone({ messages: o.messages, toolChoice: o.toolChoice })),
			{ message: turns[i++] ?? { role: 'assistant', content: 'Done.' }, verified: true }
		)
	});
	const out = await runOp('maia.chat', { message }, { ...admin });
	return { out, seen, events };
}

const say = (content: string): AiMessage => ({ role: 'assistant', content });
const exec = (calls: unknown[]): AiMessage => ({
	role: 'assistant',
	content: null,
	tool_calls: [
		{
			id: 'c1',
			type: 'function',
			function: { name: 'execute', arguments: JSON.stringify({ calls }) }
		}
	]
});

const titles = async () => (await sql('SELECT title FROM artifact')).map((r) => r.title);

test('a claim with no call is asked again with a tool required, then told as nothing changed', async () => {
	const claim = 'Done. The kiln note is saved in the library.';
	const { out, seen } = await chat('remember that the kiln vents open first', [
		say(claim),
		say(claim)
	]);
	expect(seen.length).toBe(2);
	expect(seen[0].toolChoice).toBeUndefined();
	expect(seen[1].toolChoice).toBe('required');
	expect(out.reply).not.toMatch(/\bdone\b|saved/i);
	expect(out.reply).toMatch(/did not change anything/i);
	expect(out.changes).toEqual([]);
	expect(await titles()).not.toContain('The kiln vents open first');
});

test('asked again, she makes the call, and her reply passes', async () => {
	const { out, seen } = await chat('remember that the glaze needs oak ash', [
		say('Done, it is saved.'),
		exec([
			{
				op: 'artifact.add',
				input: {
					kind: 'other',
					title: 'The glaze needs oak ash',
					url: 'https://example.com/the-glaze-needs-oak-ash'
				}
			}
		]),
		say('Saved "The glaze needs oak ash" in the library.')
	]);
	expect(seen[1].toolChoice).toBe('required');
	expect(seen[2].toolChoice).toBeUndefined();
	expect(out.changes).toEqual([expect.stringMatching(/^artifact\.add/)]);
	expect(out.reply).toStartWith('Saved "The glaze needs oak ash" in the library.');
	expect(await titles()).toContain('The glaze needs oak ash');
});

test('an answer that changed something, or claims nothing, is shown as it is', async () => {
	const { out, seen } = await chat('what is in the library?', [
		say('I did not change anything; three artifacts are waiting for you.')
	]);
	expect(seen.length).toBe(1);
	expect(out.reply).toBe('I did not change anything; three artifacts are waiting for you.');
});

test('her past false claims reach her as withdrawn, not as her own words', async () => {
	await sql(
		`INSERT INTO maia_message (id, user_id, role, content, steps) VALUES ($1, $2, 'assistant', $3, '[]')`,
		[crypto.randomUUID(), admin.id, 'Done. All three are saved.\n\n[tools used: execute ok]']
	);
	const { seen } = await chat('and now?', [say('Nothing to do.')]);
	const hers = seen[0].messages.filter((m) => m.role === 'assistant').map((m) => m.content ?? '');
	expect(hers.join('\n')).not.toMatch(/All three are saved/);
	expect(hers.join('\n')).toMatch(/Withdrawn: this earlier answer claimed a change/);
});

test('what counts as a claim', () => {
	expect(claimsAction('Done. The artifact is saved.')).toBe(true);
	expect(claimsAction('Captured it in the library.')).toBe(true);
	expect(claimsAction('I did not save it.')).toBe(false);
	expect(claimsAction('Should I save it?')).toBe(false);
	expect(claimsAction('I will forget it if you confirm.')).toBe(false);
});
