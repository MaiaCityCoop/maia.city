// G-9 (I-2) Every trace record written through the MCP names the agent client and session;
// records written in the browser carry none.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
const {
	run: runOp,
	actors: { agent: asAgent, admin: browser }
} = useLocal('gate-agent-identity');
const agent = { ...asAgent, session: undefined };

test('a record written over the MCP names its client and session', async () => {
	const intent = await runOp('intent.create', { title: 'Who wrote this' }, browser);
	const { handleMcp } = await import('../api/mcp');
	const res = await handleMcp(
		new Request('http://localhost/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				'mcp-session-id': 'session-7'
			},
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'tools/call',
				params: {
					name: 'execute',
					arguments: {
						calls: [
							{
								op: 'trace.append',
								input: { intent: intent.id, kind: 'note', title: 'From an agent' }
							}
						]
					}
				}
			})
		}),
		agent
	);
	expect(res.status).toBe(200);
	await runOp(
		'trace.append',
		{ intent: intent.id, kind: 'note', title: 'From the browser path' },
		browser
	);
	const full = await runOp('intent.get', { intent: intent.id }, browser);
	const byAgent = full.trace.find((t: { title: string }) => t.title === 'From an agent');
	const byBrowser = full.trace.find((t: { title: string }) => t.title === 'From the browser path');
	expect(byAgent).toMatchObject({ agent: 'Claude Code', session: 'session-7' });
	expect(byBrowser.agent ?? null).toBeNull();
});
