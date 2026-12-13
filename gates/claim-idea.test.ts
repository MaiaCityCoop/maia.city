// G (I-187) An idea leaves Idea the moment a session starts on it. Seen 2026-12-09: I-175, I-176
// and I-177 were being worked on by Claude sessions and sat in the Idea column; I-176 was coded on
// a branch for about 20 minutes before it was defined. intent.claim took only defined, working and
// delegated ideas, so a session on an idea nobody delegated had no way to say "I am on this" and
// nothing kept a second session off it. Now any idea is claimable: it stays an idea (the rules for
// leaving idea are unchanged), the board shows it under Building with its holder, a second session is
// refused, and every session is told to claim before its first edit.
import { expect, test } from 'bun:test';
import { ada, bob, useBrain } from '../test/helpers/brain';

const { run } = useBrain('claim-idea');

test('an idea nobody delegated is claimed by the session that starts on it', async () => {
	const i = await run('intent.create', { title: 'Worked on before it is defined' });
	expect((await run('intent.get', { intent: i.id })).delegate_to).toBeNull();
	const { claim } = await run('intent.claim', { intent: i.id });
	expect(claim.token).toBeGreaterThan(0);

	const got = await run('intent.get', { intent: i.id });
	expect(got.state).toBe('idea');
	expect(got.claim).toMatchObject({ session: ada.session, agent: ada.client });
	expect(got.trace.map((t: { title: string }) => t.title)).toContain('Claimed by Claude Code');

	// The board puts it under Building, with its holder.
	const listed = (await run('intent.list', {})).intents ?? (await run('intent.list', {}));
	const card = (listed as { id: string; claim_agent: string | null }[]).find((c) => c.id === i.id);
	expect(card?.claim_agent).toBe('Claude Code');
	const { columnOf } = await import('../src/lib/stages');
	expect(columnOf({ state: 'idea' }, true)).toBe('working');

	// A second session is kept off it while the lease runs.
	await expect(run('intent.claim', { intent: i.id }, bob)).rejects.toThrow('claimed');
});

test('claiming changes nothing about what leaving idea needs', async () => {
	const i = await run('intent.create', { title: 'Claimed, not yet defined' });
	await run('intent.claim', { intent: i.id });
	await expect(run('intent.move', { intent: i.id, state: 'defined' })).rejects.toThrow(
		'not_defined'
	);
	expect((await run('intent.get', { intent: i.id })).state).toBe('idea');
});

test('an archived intent is still not claimable', async () => {
	const i = await run('intent.create', { title: 'Dropped' });
	await run('intent.move', { intent: i.id, state: 'archived' });
	await expect(run('intent.claim', { intent: i.id })).rejects.toThrow('not_claimable');
});

test('every session is told to claim before its first edit, an idea too', async () => {
	const { buildInstructions } = await import('../api/instructions');
	const { getAdapters } = await import('../api/adapters');
	const text = await buildInstructions(getAdapters(), { ...ada, agent: false } as never);
	expect(text).toMatch(/intent\.claim[^\n]*before[^\n]*first edit/);
	expect(text).toMatch(/an idea too/);
});
