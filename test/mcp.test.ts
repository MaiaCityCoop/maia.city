// The MCP as an agent sees it: search the catalog, execute JSON plans, roles enforced.
import { beforeAll, expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { useLocal } from './helpers/local';

let handleMcp: (req: Request, user: User) => Promise<Response>;
const admin: User = { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const traveler: User = {
	id: 'u-trav',
	name: 'Tom',
	role: 'traveler',
	liveRole: 'traveler',
	agent: true
};

useLocal('mcp', { as: admin });
beforeAll(async () => {
	({ handleMcp } = await import('../api/mcp'));
});

let nextId = 1;
async function call(user: User, name: string, args: Record<string, unknown>) {
	const res = await handleMcp(
		new Request('http://localhost/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream'
			},
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: nextId++,
				method: 'tools/call',
				params: { name, arguments: args }
			})
		}),
		user
	);
	const body = (await res.json()) as { result: { content: { text: string }[]; isError?: boolean } };
	return { isError: body.result.isError ?? false, data: JSON.parse(body.result.content[0].text) };
}

test('tools/list offers exactly search and execute', async () => {
	const res = await handleMcp(
		new Request('http://localhost/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream'
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'tools/list' })
		}),
		admin
	);
	const { result } = (await res.json()) as { result: { tools: { name: string }[] } };
	expect(result.tools.map((t) => t.name).sort()).toEqual(['execute', 'search']);
});

test('search lists ops with roles and input schemas, without browser plumbing', async () => {
	const { data } = await call(admin, 'search', {});
	const names = data.operations.map((o: { name: string }) => o.name);
	expect(names).toContain('identity.create');
	expect(names).not.toContain('app.boot');
	expect(
		data.operations.find((o: { name: string }) => o.name === 'identity.create').input.properties
			.name
	).toBeTruthy();
	expect(
		(await call(admin, 'search', { query: 'artifact' })).data.operations.length
	).toBeGreaterThan(0);
});

const newIdentity = { kind: 'human', name: 'From an agent', links: ['https://example.com/agent'] };

test('execute runs a plan in order', async () => {
	const { isError, data } = await call(admin, 'execute', {
		calls: [{ op: 'identity.create', input: newIdentity }, { op: 'identity.list' }]
	});
	expect(isError).toBe(false);
	const created = data.results[0].result;
	expect(created.id).toBeString();
	expect(data.results[1].result.some((c: { name: string }) => c.name === 'From an agent')).toBe(
		true
	);
});

test('roles hold for agents: a traveler can neither read nor write', async () => {
	const denied = await call(traveler, 'execute', {
		calls: [{ op: 'identity.list' }, { op: 'identity.create', input: newIdentity }]
	});
	expect(denied.isError).toBe(true);
	expect(denied.data.stoppedAt).toBe(0);
	expect(denied.data.results[0].error).toBe('forbidden');
	const plan = await call(admin, 'execute', {
		calls: [{ op: 'identity.list' }, { op: 'artifact.library' }]
	});
	expect(plan.isError).toBe(false);
});

test('initialize issues a session id; later requests keep the one they send', async () => {
	const init = await handleMcp(
		new Request('http://localhost/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream'
			},
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 9,
				method: 'initialize',
				params: {
					protocolVersion: '2025-06-18',
					capabilities: {},
					clientInfo: { name: 't', version: '1' }
				}
			})
		}),
		admin
	);
	expect(init.headers.get('mcp-session-id')).toMatch(/^[0-9a-f-]{36}$/);
	const later = await handleMcp(
		new Request('http://localhost/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				'mcp-session-id': 'kept-1'
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'tools/list' })
		}),
		admin
	);
	expect(later.status).toBe(200);
	expect(later.headers.get('mcp-session-id')).toBeNull();
});

test('bad input and unknown ops are reported, not run', async () => {
	expect(
		(await call(admin, 'execute', { calls: [{ op: 'identity.create', input: {} }] })).data
			.results[0].error
	).toMatch(/^bad_input/);
	expect(
		(await call(admin, 'execute', { calls: [{ op: 'db.drop_everything' }] })).data.results[0].error
	).toBe('unknown_op');
});
