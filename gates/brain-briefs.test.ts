// G (I-109) A fresh session really gets briefed. 2026-12-08 audit (compare-interface.md): no session
// was briefed: the installed mod was 0.7.0 without the brain, agent beliefs and journal lines and
// captures without a project were dropped, the wake asked for the transcript's id while handoffs
// are kept under the MCP session's, and the footer named an operation that cannot read by id.
// I-279: live's MCP briefs every session itself, so this drives the real MCP (api/mcp.ts) the way
// a client connects, against the real ops on a local server: what an agent keeps in one MCP
// session is what the next session's instructions show.
import { beforeAll, expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const agent: User = {
	id: 'u-brief',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: true,
	session: 'mcp-session-1'
};
const { run } = useLocal('gate-briefs', { as: agent });
let handleMcp: (req: Request, user: User) => Promise<Response>;

/** A client connecting: the initialize answer's instructions, for the repository the URL names. */
async function connect(project?: string): Promise<string> {
	const url = `http://localhost/mcp${project ? `?project=${project}` : ''}`;
	const res = await handleMcp(
		new Request(url, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				'mcp-session-id': agent.session!
			},
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'initialize',
				params: {
					protocolVersion: '2025-06-18',
					capabilities: {},
					clientInfo: { name: 't', version: '1' }
				}
			})
		}),
		agent
	);
	const body = (await res.json()) as { result: { instructions?: string } };
	const text = body.result.instructions ?? '';
	return text.slice(Math.max(0, text.indexOf('<maia-brain')));
}

beforeAll(async () => {
	({ handleMcp } = await import('../api/mcp'));
});

test('what an agent kept in this MCP session is in the next briefing, own handoff first', async () => {
	// The agent keeps things the way the instructions say, project left out where it holds anywhere.
	await run('brain.capture', {
		text: 'The judge reuses verdicts per gate since I-95.',
		impact: 'Seeded impact: reuse per gate cut the next stage to 60 s.'
	});
	await run('brain.believe', { content: 'Seeded belief: small PRs land faster.', verdict: 'hold' });
	await run('brain.journal', { text: 'Seeded journal: the brain woke today.' });
	await run('brain.handoff', { project: 'maia.city', text: 'Own handoff: next, the e2e gate.' });
	await run(
		'brain.handoff',
		{ project: 'maia.city', text: 'Other handoff: written later elsewhere.' },
		{ ...agent, session: 'mcp-session-2' }
	);
	await run('brain.capture', {
		text: 'Seeded for another repository.',
		impact: 'Elsewhere only.',
		project: 'client-x'
	});

	const wake = await connect();
	expect(wake).toContain('<maia-brain');
	expect(wake).toContain('Seeded impact: reuse per gate');
	expect(wake).toContain('still forming, ');
	expect(wake).toContain('Seeded belief: small PRs land faster.');
	expect(wake).toContain('Seeded journal: the brain woke today.');
	const where = wake.slice(wake.indexOf('### where things were left'));
	expect(where.split('\n')[1]).toBe('> Own handoff: next, the e2e gate.');
	expect(where).toContain('Other handoff: written later elsewhere.');
	expect(wake).not.toContain('Elsewhere only.');
	// The footer names an operation that reads what it lists.
	expect(wake).not.toContain('brain.recall');
	const ids =
		/memory ids: ([^.]+)\. Read one whole with brain\.get/.exec(wake)?.[1].split(', ') ?? [];
	expect(ids.length).toBeGreaterThan(0);
	for (const id of ids) expect(await run('brain.get', { id })).toBeTruthy();
});

test('what agents search says what the operations do; optional inputs are optional', async () => {
	const { catalog } = await import('../api/ops');
	const op = (name: string) => catalog(name).find((o) => o.name === name)!;
	const required = (name: string) => (op(name).input as { required?: string[] }).required ?? [];
	expect(required('brain.capture')).toEqual(['text']);
	expect(required('brain.wake')).toEqual(['project']);
	expect(required('brain.reflect')).not.toContain('verdict');
	// recall finds memories by words and meaning, with handoffs and journal entries beside them
	// (I-112), and an id is read with brain.get.
	const recall = op('brain.recall').description;
	expect(recall).toContain('Finds memories by words and meaning');
	expect(recall).toContain('handoffs and journal entries');
	expect(recall).toContain('brain.get { id }');
	expect(op('brain.handoff').description).toContain('Leave session out');
	await expect(
		run('brain.capture', { text: 'Importance auto is accepted.', importance: 'auto' })
	).resolves.toBeTruthy();
});

test('an old handoff still briefs a new session; a person rule is never pushed out by agent ones', async () => {
	const { getAdapters } = await import('../api/adapters');
	const person: User = { ...agent, agent: false, session: null };
	// Left four days ago in another session, in a quiet repository.
	await run(
		'brain.handoff',
		{ project: 'quiet.repo', text: 'Weekend handoff: pick up the migration.' },
		{ ...agent, session: 'mcp-friday' }
	);
	await getAdapters().db.query(
		`UPDATE brain_handoff SET created_at = now() - interval '4 days' WHERE project = 'quiet.repo'`
	);
	await run(
		'brain.capture',
		{ text: 'Ask before spending money.', standing: true, project: 'quiet.repo' },
		person
	);
	for (let i = 0; i < 6; i++)
		await run('brain.capture', { text: `Agent rule ${i}.`, standing: true, project: 'quiet.repo' });

	const wake = await connect('quiet.repo');
	expect(wake).toContain('> Weekend handoff: pick up the migration.');
	const rules = wake.slice(wake.indexOf('### how we work, every session'));
	expect(rules).toContain('Ask before spending money.');
	expect(rules).not.toContain('Agent rule');
});
