// MCP on every environment: two tools over the ops registry.
//   search  → find operations (name, kind, role, description, input schema)
//   execute → run a JSON list of operation calls, in order, as the signed-in account
// No raw SQL, no code: agents can do exactly what the app can, with the same roles.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import * as z from 'zod';
import { getAdapters, type Runtime } from './adapters';
import { config } from './config';
import { projectOf, renderWake, type Wake } from './brain';
import { instructions as baseInstructions } from './instructions';
import type { User } from './identity';
import { EACH_MAX, executeOps, runCall, searchOps } from './agent-tools';
import { EXECUTE_DESCRIPTION, SEARCH_DESCRIPTION } from './tool-descriptions';

// I-171: compact JSON; indentation added about a third to every answer.
const text = (value: unknown) => ({
	content: [{ type: 'text' as const, text: JSON.stringify(value) }]
});

function server(user: User, runtime: Runtime, instructions?: string) {
	const mcp = new McpServer(
		{ name: `maia-city-${config.env}`, version: '1.0.0' },
		instructions ? { instructions } : undefined
	);

	mcp.registerTool(
		'search',
		{
			title: 'Search operations',
			description: SEARCH_DESCRIPTION(user),
			inputSchema: {
				query: z
					.string()
					.optional()
					.describe('Words to match in names/descriptions; omit to list all.')
			},
			annotations: { readOnlyHint: true }
		},
		async ({ query }) => text(searchOps(user, query))
	);

	mcp.registerTool(
		'execute',
		{
			title: 'Execute operations',
			description: EXECUTE_DESCRIPTION,
			inputSchema: {
				calls: z
					.array(
						z.object({
							op: z.string(),
							input: z.record(z.string(), z.unknown()).optional(),
							each: z
								.array(z.record(z.string(), z.unknown()))
								.min(1)
								.max(EACH_MAX)
								.optional()
								.describe('A query only: run it once per item, merged over input.'),
							fields: z
								.array(z.string().min(1).max(200))
								.max(100)
								.optional()
								.describe('Paths to keep in the answer, such as "authors.name".')
						})
					)
					.min(1)
					.max(20)
			}
		},
		async ({ calls }) => {
			const r = await executeOps(user, calls, runtime);
			if ('stoppedAt' in r) return { ...text(r), isError: true };
			return text(r);
		}
	);
	return mcp;
}

/**
 * Stateless streamable HTTP: a fresh server and transport per request. A session id is
 * issued at initialize (Mcp-Session-Id) but nothing is stored: clients send it back, and
 * it only says which conversation a call came from.
 */
export async function handleMcp(req: Request, user: User): Promise<Response> {
	if (req.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
	const runtime = getAdapters();
	const sent = req.headers.get('mcp-session-id');
	const session = sent && /^[\w.:-]{1,200}$/.test(sent) ? sent : null;
	const initialize = await isInitialize(req.clone());
	const issued = initialize && !session ? crypto.randomUUID() : null;
	const project = projectOf(req.url);
	const who = { ...user, session: session ?? issued };
	// I-279: the instructions, then the shared brain's wake for the project, when a session starts.
	const instructions = initialize ? await connectText(runtime, who, project) : undefined;
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true
	});
	await server(who, runtime, instructions).connect(transport);
	const res = await transport.handleRequest(req);
	if (!issued) return res;
	const headers = new Headers(res.headers);
	headers.set('mcp-session-id', issued);
	return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

async function isInitialize(req: Request): Promise<boolean> {
	// A body that is not JSON is not an initialize request.
	const body = await req.json().catch(() => null);
	const msgs = Array.isArray(body) ? body : [body];
	return msgs.some(
		(m) => m && typeof m === 'object' && (m as { method?: string }).method === 'initialize'
	);
}

/** What a session is told on connect: the short static instructions, then the wake packet. */
export async function connectText(runtime: Runtime, user: User, project: string): Promise<string> {
	return [baseInstructions(user), await wakeBlock(user, project, runtime)]
		.filter(Boolean)
		.join('\n\n');
}

/** The wake packet for a new MCP session; null when the brain holds or allows nothing. */
async function wakeBlock(user: User, project: string, runtime: Runtime): Promise<string | null> {
	// A brain that cannot be read leaves the session unbriefed: a briefing never fails a session.
	const w = (await runCall(user, { op: 'brain.wake', input: { project } }, runtime).catch(
		() => null
	)) as Wake | null;
	try {
		return renderWake(w, project);
	} catch {
		return null;
	}
}
