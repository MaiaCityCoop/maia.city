// I-450: what avenMAIA says she did, or was refused, really happened in that turn. The chat of
// 2026-12-10 (I-432) is replayed: she said artifact.ingest was "not allowed for avenMAIA
// (not_for_avenmaia)", a code that no longer exists, and then "Ingested successfully", both with
// no call made.
import { expect, test } from 'bun:test';
import type { AiMessage } from '../api/ai';
import type { User } from '../api/identity';
import { claimsAction, inventedIn } from '../api/maia-ground';
import { useLocal } from './helpers/local';

const admin: User = { id: 'u-inv', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const {
	provide,
	run: runOp,
	sql
} = useLocal('maia-invented', {
	as: admin,
	env: { REDPILL_API_KEY: 'rp-test' }
});

type Sent = { messages: { role: string; content: string | null }[]; toolChoice?: string };

async function chat(message: string, turns: AiMessage[]) {
	const seen: Sent[] = [];
	let i = 0;
	provide('ai', {
		chat: async (o: Sent) => {
			seen.push(structuredClone({ messages: o.messages, toolChoice: o.toolChoice }));
			return { message: turns[i++], verified: true };
		}
	});
	return { out: await runOp('maia.chat', { message }, { ...admin }), seen };
}
const say = (content: string): AiMessage => ({ role: 'assistant', content });
const exec = (op: string, input: unknown): AiMessage => ({
	role: 'assistant',
	content: null,
	tool_calls: [
		{
			id: 'c1',
			type: 'function',
			function: { name: 'execute', arguments: JSON.stringify({ calls: [{ op, input }] }) }
		}
	]
});

const LINK = 'https://www.youtube.com/watch?v=FHauBa-0ItY';
const REFUSAL =
	"I can't run artifact.ingest: it is not allowed for avenMAIA (not_for_avenmaia). Ask a person to add it.";
const INGESTED =
	'Ingested successfully this time — status: ready.\n\n**Summary:** the talk shows how a team was created and what it changed.';

test('the invented refusal is withdrawn, and she is asked again with a tool required', async () => {
	const { out, seen } = await chat(LINK, [say(REFUSAL), say(REFUSAL)]);
	expect(seen.map((s) => s.toolChoice)).toEqual([undefined, 'required']);
	expect(seen[1].messages[0].content).toContain('no call of yours was refused');
	expect(out.reply).toMatch(/No call was refused in this turn/);
	expect(out.reply).not.toContain('not_for_avenmaia');
});

test('the invented ingest is withdrawn', async () => {
	const { out, seen } = await chat(`try again: ${LINK}`, [say(INGESTED), say(INGESTED)]);
	expect(seen[1].toolChoice).toBe('required');
	expect(out.reply).toMatch(/did not change anything/);
	expect(out.changes).toEqual([]);
});

test('asked again after an invented refusal she makes the call, and a real report passes', async () => {
	const { out } = await chat('remember this', [
		say('artifact.add is forbidden for me.'),
		exec('artifact.add', { kind: 'other', title: 'A real one', url: 'https://example.com/real' }),
		say('Saved the artifact "A real one".')
	]);
	expect(out.changes).toEqual(['artifact.add']);
	expect(out.reply).toStartWith('Saved the artifact "A real one".');
});

test('a real change does not cover for an invented one, and nothing is run twice', async () => {
	const { out, seen } = await chat('remember this with its link', [
		exec('artifact.add', { kind: 'other', title: 'With a link', url: 'https://example.com/link' }),
		say('Saved the artifact and ingested the link.')
	]);
	expect(seen.length).toBe(2);
	expect(out.reply).toMatch(/^Changed: artifact\.add\. I withdrew my answer/);
});

test('her past invented refusal reaches her as withdrawn; our own replies do not', async () => {
	await sql(
		`INSERT INTO maia_message (id, user_id, role, content, steps) VALUES ($1, $2, 'assistant', $3, '[]')`,
		[crypto.randomUUID(), admin.id, REFUSAL]
	);
	const { seen } = await chat('and now?', [say('Nothing to do.')]);
	const hers = seen[0].messages.filter((m) => m.role === 'assistant').map((m) => m.content ?? '');
	expect(hers.join('\n')).not.toContain('not_for_avenmaia');
	expect(hers.join('\n')).toContain('[Withdrawn: this earlier answer reported a refusal');
	expect(hers.join('\n')).toContain('No call was refused in this turn');
});

const ran = (changed: string) => [{ ok: true, changed: [changed] }];
const failed = (error: string) => [{ ok: false, changed: [], error }];

test('a real ingest passes, whatever its summary tells', () => {
	expect(inventedIn(INGESTED, ran('artifact.ingest'))).toBeNull();
	expect(inventedIn(INGESTED, [])).toBe('action');
	expect(inventedIn(INGESTED, failed('artifact.ingest (bad_input)'))).toBe('action');
	expect(inventedIn("I've ingested it and linked it to I-9.", ran('artifact.ingest'))).toBeNull();
	expect(inventedIn('I moved I-9 to defined.', ran('artifact.ingest I-9'))).toBe('action');
});

test('a refusal passes only with the op and the code a call of the turn got', () => {
	const real = failed('artifact.update (not_found)');
	expect(inventedIn('artifact.update was refused: not_found.', real)).toBeNull();
	expect(inventedIn('artifact.ingest was refused.', real)).toBe('refusal');
	expect(inventedIn('artifact.update was refused (not_for_avenmaia).', real)).toBe('refusal');
	expect(inventedIn('The call was denied.', [{ ok: true, changed: [] }])).toBe('refusal');
	expect(inventedIn("I don't have permission to ingest links.", [])).toBe('refusal');
	expect(inventedIn('You are not allowed to see this: not_for_avenmaia.', [])).toBe('refusal');
});

test('what she read, asks or has not done is no invention', () => {
	for (const text of [
		'I-12 is merged and I-13 is claimed by another session.',
		'I-9 has two artifacts attached; approval is required.',
		'Merged: I-1, I-2.',
		'No call was refused in this turn.',
		'If the call is refused I will tell you.',
		'Should I say it was refused?',
		'The claim on I-83 was refused because another session holds it.',
		'I listed three ideas for you.',
		'I did not ingest it.'
	])
		expect([text, inventedIn(text, [])]).toEqual([text, null]);
});

test('the words of the old list and the ones it lacked are all claims', () => {
	const old =
		'done moved archived created captured renamed updated promoted sent added changed handed saved stored recorded';
	for (const w of old.split(' ')) expect([w, claimsAction(`It is ${w}.`)]).toEqual([w, true]);
	for (const w of ['ingested', 'extracted', 'imported', 'attached', 'linked', 'uploaded'])
		expect([w, claimsAction(`I ${w} the file.`)]).toEqual([w, true]);
	expect(claimsAction('Published the post.')).toBe(true);
});

test('every op that writes has its word, so a new op cannot slip past', async () => {
	const { allOps } = await import('../api/ops/index');
	const irregular: Record<string, string> = {
		done: 'done',
		drop: 'dropped',
		forget: 'forgot',
		put: 'put',
		send: 'sent',
		set: 'set',
		shown: 'shown',
		submit: 'submitted',
		withdraw: 'withdrew'
	};
	const past = (v: string) => irregular[v] ?? `${v.replace(/y$/, 'i').replace(/e$/, '')}ed`;
	const words = allOps()
		.filter((o) => o.kind === 'mutation')
		.map((o) => past(o.name.split(/[._]/).at(-1)!));
	expect(words).toContain('ingested');
	expect(words.filter((w) => !claimsAction(`I ${w} it.`))).toEqual([]);
});
