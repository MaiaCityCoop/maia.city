import type { AiMessage } from '../api/ai';
// I-85: avenMAIA cannot say "Done" unless the change happened. Seen 2026-12-08: "promote intine
// 83 to waiting" got 'Done. I-83 ("Add a Waiting column and rename the Define action") is moved
// from idea to waiting' with no call made; I-83 has another title and nothing was delegated.
// A claim with no change behind it is withdrawn, she is asked again with a tool required, and
// if still nothing changed the admin is told so. Past false claims stop reaching her as her own
// words, Waiting means intent.delegate, and an intent's title in her reply is its real one.
import { expect, test } from 'bun:test';
import { claimsAction, trueTitles } from '../api/maia-ground';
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

const nameOf = async (id: string) =>
	(await runOp('intent.get', { intent: id }, admin)).name as string;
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

test('a claim with no call is asked again with a tool required, then told as nothing changed', async () => {
	const idea = await runOp('intent.create', { title: 'Intent states are derived from git' }, admin);
	const claim = `Done. ${await nameOf(idea.id)} ("Add a Waiting column") is moved from idea to waiting.`;
	const { out, seen } = await chat(
		`promote intine ${(await nameOf(idea.id)).slice(2)} to waiting`,
		[say(claim), say(claim)]
	);
	expect(seen.length).toBe(2);
	expect(seen[0].toolChoice).toBeUndefined();
	expect(seen[1].toolChoice).toBe('required');
	expect(out.reply).not.toMatch(/\bdone\b|moved/i);
	expect(out.reply).toMatch(/did not change anything/i);
	expect(out.changes).toEqual([]);
	expect((await runOp('intent.get', { intent: idea.id }, admin)).delegate_to).toBeNull();
});

test('asked again, she makes the call, and her reply names the real title', async () => {
	const idea = await runOp('intent.create', { title: 'Intent states are derived from git' }, admin);
	const name = await nameOf(idea.id);
	const { out, seen } = await chat(`promote ${name} to waiting`, [
		say(`Done, ${name} is in Waiting.`),
		exec([{ op: 'intent.delegate', input: { intent: idea.id, to: 'claude' } }]),
		say(`Delegated ${name} ("Add a Waiting column") to Claude.`)
	]);
	expect(seen[1].toolChoice).toBe('required');
	expect(seen[2].toolChoice).toBeUndefined();
	expect(out.changes).toEqual([`intent.delegate ${idea.id}`]);
	expect(out.reply).toBe(`Delegated ${name} ("Intent states are derived from git") to Claude.`);
	expect((await runOp('intent.get', { intent: idea.id }, admin)).delegate_to).toBe('claude');
});

test('an answer that changed something, or claims nothing, is shown as it is', async () => {
	const { out, seen } = await chat('what is on the board?', [
		say('I did not change anything; three ideas are waiting for you.')
	]);
	expect(seen.length).toBe(1);
	expect(out.reply).toBe('I did not change anything; three ideas are waiting for you.');
});

test('her past false claims reach her as withdrawn, not as her own words', async () => {
	await sql(
		`INSERT INTO maia_message (id, user_id, role, content, steps) VALUES ($1, $2, 'assistant', $3, '[]')`,
		[crypto.randomUUID(), admin.id, 'Done. All three are delegated.\n\n[tools used: execute ok]']
	);
	const { seen } = await chat('and now?', [say('Nothing to do.')]);
	const hers = seen[0].messages.filter((m) => m.role === 'assistant').map((m) => m.content ?? '');
	expect(hers.join('\n')).not.toMatch(/All three are delegated/);
	expect(hers.join('\n')).toMatch(/Withdrawn: this earlier answer claimed a change/);
});

test('she is told what each delegation starts, and to read an intent before naming it', async () => {
	const { seen } = await chat('hi', [say('Hello.')]);
	const system = seen[0].messages[0].content ?? '';
	// I-459: one kind of agent is started by her call, the others are not. She may not blur them.
	expect(system).toMatch(
		/'cloud-worker' starts one new cloud session at once, so delegate to it only when the admin asks/
	);
	expect(system).toMatch(/'claude' only notes the intent and a person starts the session\./);
	expect(system).toMatch(/never that something started when it does not/);
	expect(system).toMatch(/only after reading it with intent\.get/);
});

test('what counts as a claim, and titles are checked against the board', async () => {
	expect(claimsAction('Done. I-83 is moved to waiting.')).toBe(true);
	expect(claimsAction('Delegated I-50 to Claude.')).toBe(true);
	expect(claimsAction('I did not move it.')).toBe(false);
	expect(claimsAction('Should I delegate I-50?')).toBe(false);
	expect(claimsAction('I will archive it if you confirm.')).toBe(false);
	const titles: Record<string, string> = { '83': 'Intent states are derived from git' };
	const fixed = await trueTitles(
		'I-83 ("Add a Waiting column") and I-9 "Unknown"',
		async (s) => titles[s]
	);
	expect(fixed).toBe('I-83 ("Intent states are derived from git") and I-9 "Unknown"');
});
