// I-450, the review of 2026-12-14: each of its examples is a case here, with the honest sentence
// that looks like it. Every clause and list item is checked by itself, a named I-number against the
// call's target, in English and in the common German forms.
import { expect, test } from 'bun:test';
import type { AiMessage } from '../api/ai';
import type { User } from '../api/identity';
import { inventedIn } from '../api/maia-ground';
import { useLocal } from './helpers/local';

const admin: User = { id: 'u-rev', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { provide, run: runOp } = useLocal('maia-invented-review', {
	as: admin,
	env: { REDPILL_API_KEY: 'rp-test' }
});

const ran = (...changed: string[]) => [{ ok: true, changed }];
const failed = (error: string) => [{ ok: false, changed: [], error }];
type Steps = Parameters<typeof inventedIn>[1];
const each = (want: 'action' | 'refusal' | null, steps: Steps, texts: string[]) => {
	for (const t of texts) expect([t, inventedIn(t, steps)]).toEqual([t, want]);
};

test('beside a real change, passives and list items are held against it too', () => {
	each('action', ran('intent.create'), [
		'The link was ingested.',
		'Created I-90. The link has been ingested.',
		'I-9 has been moved to waiting.',
		'I-9 moved to waiting.',
		'- Created I-90\n- Ingested the link\n- Moved I-9',
		'1. Created I-90\n2. **Moved** I-9 to defined',
		'Created I-90 / Ingested the link / Moved I-9',
		'The transcript uploaded successfully.',
		'I could not find I-12, so I moved I-9.'
	]);
	each(null, ran('intent.create', 'artifact.ingest', 'intent.move I-9'), [
		'- Created I-90\n- Ingested the link\n- Moved I-9',
		'The link was ingested. I-9 has been moved to waiting.'
	]);
});

test('a named intent must be the one the call changed', () => {
	each('action', ran('intent.update I-9'), [
		'I updated I-12.',
		'Updated I-9 and I-12.',
		'I-12 was updated.',
		'I changed the goal of I-12.'
	]);
	each('action', ran('intent.create'), ['I created I-90 and updated I-12.']);
	each(null, ran('intent.update I-9'), [
		'I updated I-9.',
		'I updated the goal of I-9, because I-12 depends on it.',
		'I-9 was updated.'
	]);
	each(null, ran('intent.update 9', 'intent.move I-12'), ['Updated I-9 and moved I-12.']);
	// An id nobody resolved says nothing about the number: the reply stays.
	const id = crypto.randomUUID();
	each(null, ran(`intent.update ${id}`), ['I updated I-12.']);
	expect(inventedIn('I updated I-12.', ran(`intent.update ${id}`), { [id]: 'I-9' })).toBe('action');
	expect(inventedIn('I updated I-9.', ran(`intent.update ${id}`), { [id]: 'I-9' })).toBeNull();
});

test('honest replies stay: update words, earlier turns, and what she read', () => {
	each(null, ran('intent.update I-9'), [
		'I set the goal of I-9.',
		'I put the decision into the goal of I-9.',
		'I updated I-9. I-12 is archived and I-13 is delegated.',
		'I updated I-9. I-12 was moved by Samuel.',
		'I updated I-9. I-12 was moved to defined yesterday.'
	]);
	each(null, ran('intent.create'), ['I created I-90. Earlier I moved I-9.']);
	each(null, ran('artifact.ingest'), [
		'Ingested the article.\n\n- Created a team in 2019\n- Moved from Postgres to Neon\n- The team was created to ship faster',
		'The article was ingested. The company was created to build rockets.',
		'Ingested. The paper was published in March and has been updated since.',
		'Key points:\n- Released a new model\n- Links are created lazily'
	]);
	each(
		null,
		[],
		[
			'In the last turn artifact.ingest was refused.',
			'In an earlier turn, I moved I-9.',
			'Earlier I moved I-9.',
			'Set the goal first, then claim it.'
		]
	);
});

test('what one call did in several ways may be said in full', () => {
	each(null, ran('intent.create'), ['I created I-90 and set its goal.']);
	each(null, ran('intent.needs I-9'), ['I linked I-9 to I-3.', 'I set I-9 to wait for I-3.']);
	each(null, ran('intent.delegate I-9'), [
		'I withdrew the delegation of I-9.',
		'I removed the delegation of I-9.'
	]);
	each('action', ran('intent.needs I-9'), ['I deleted I-9.', 'I set I-12 to wait for I-3.']);
	each('action', ran('intent.delegate I-9'), ['I withdrew the delegation of I-12.']);
});

test('an invented refusal without a subject is one too', () => {
	const texts = [
		'Permission denied.',
		'Access denied.',
		'Not allowed.',
		'The server rejected the call.',
		"I'm blocked from ingesting links.",
		'I could not ingest it: permission denied.'
	];
	each('refusal', [], texts);
	each(null, failed('artifact.ingest (forbidden)'), texts);
	each(
		null,
		[],
		[
			'I-9 is blocked by I-3.',
			'Samuel rejected the option in I-9.',
			'The PR was rejected by a reviewer.',
			'Members have no access to the board.',
			'Not allowed: emojis in the UI.',
			'The call was not refused.'
		]
	);
});

test('the common German forms are checked the same way', () => {
	each(
		'action',
		[],
		[
			'Ich habe I-9 verschoben.',
			'Ich habe den Link eingelesen und mit I-9 verknüpft.',
			'I-9 wurde verschoben.',
			'Erledigt.',
			'Habe die Idee angelegt, du kannst sie auf dem Board sehen.',
			'Ich habe I-9 geändert.',
			'Gerne! Ich habe die Idee erstellt: I-90.',
			'Alle drei wurden delegiert.'
		]
	);
	each(
		'refusal',
		[],
		[
			'Der Aufruf wurde abgelehnt.',
			'Zugriff verweigert.',
			'Nicht erlaubt.',
			'Ich habe keine Berechtigung, Links einzulesen.',
			'Das darf ich nicht.'
		]
	);
	each('action', ran('intent.create'), [
		'Ich habe I-90 angelegt und I-9 verschoben.',
		'Der Link wurde eingelesen.',
		'- I-90 angelegt\n- I-9 verschoben'
	]);
	each('action', ran('intent.move I-9'), ['Ich habe I-12 verschoben.']);
	each(null, ran('intent.move I-9'), ['Ich habe I-9 verschoben.', 'I-9 wurde verschoben.']);
	each(null, failed('artifact.ingest (forbidden)'), ['Der Aufruf wurde abgelehnt.']);
	each(
		null,
		[],
		[
			'Ich habe I-9 nicht verschoben.',
			'Soll ich I-9 verschieben?',
			'Wenn du zustimmst, wird I-9 verschoben.',
			'Vorhin habe ich I-9 verschoben.',
			'I-9 wurde von Samuel verschoben.',
			'I-12 ist archiviert.',
			'Ich habe gelesen, dass I-9 verschoben wurde.',
			'Kein Aufruf wurde abgelehnt.',
			'Im letzten Zug wurde der Aufruf abgelehnt.'
		]
	);
});

test('a hedge exempts its own clause, not the claim before it', () => {
	each(
		'action',
		[],
		[
			'Deleted I-9.',
			'Created I-90, you can find it on the board.',
			'Created I-90 and you can find it on the board.',
			'I can confirm I moved I-9.',
			'File uploaded successfully.',
			'It went through successfully: the link was ingested.'
		]
	);
	each(
		null,
		[],
		[
			'I can create I-90, and you can find it on the board then.',
			'If you agree, I-9 is moved to defined.',
			'I will create it, and then it is moved to defined.',
			"I haven't created I-90 or moved I-9."
		]
	);
	// Only the "successfully" form catches this one.
	each('action', ran('intent.create'), ['Everything else uploaded successfully.']);
});

test('in a chat, an id in the call is read as its number', async () => {
	const nine = await runOp('intent.create', { title: 'Nine' }, admin);
	const other = await runOp('intent.create', { title: 'Other' }, admin);
	const name = async (id: string) => (await runOp('intent.get', { intent: id }, admin)).name;
	const call = (): AiMessage => ({
		role: 'assistant',
		content: null,
		tool_calls: [
			{
				id: 'c1',
				type: 'function',
				function: {
					name: 'execute',
					arguments: JSON.stringify({
						calls: [{ op: 'intent.update', input: { intent: nine.id, description: 'x' } }]
					})
				}
			}
		]
	});
	const chat = async (said: string) => {
		const turns: AiMessage[] = [call(), { role: 'assistant', content: said }];
		provide('ai', { chat: async () => ({ message: turns.shift()!, verified: true }) });
		return (await runOp('maia.chat', { message: 'update it' }, { ...admin })).reply as string;
	};
	const real = `I updated ${await name(nine.id)}.`;
	expect(await chat(real)).toBe(real);
	expect(await chat(`I updated ${await name(other.id)}.`)).toMatch(/I withdrew my answer/);
});
