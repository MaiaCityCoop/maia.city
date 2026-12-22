// The streaming door to the ops registry: POST /api/stream/<name> runs the op exactly as
// /api/op/<name> does (same validation, same roles) and answers with server-sent events: whatever
// the op emits while it runs, then `done` with its result or `error` with its code.
import { Hono } from 'hono';
import type { AppEnv, User } from '../identity';
import { OpError, runOp } from '../ops';
import { log } from '../log';

const enc = new TextEncoder();
const frame = (event: string, data: unknown) =>
	enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

/** Runs one op and streams its events; the response starts before the op finishes. */
export function sseOp(name: string, input: unknown, user: User): Response {
	const body = new ReadableStream<Uint8Array>({
		async start(out) {
			// A comment first, so proxies flush the headers and the client knows the stream is open.
			out.enqueue(enc.encode(': open\n\n'));
			try {
				const result = await runOp(name, input, user, (event, data) =>
					out.enqueue(frame(event, data))
				);
				out.enqueue(frame('done', { result }));
			} catch (e) {
				if (!(e instanceof OpError)) log('error', 'stream.op_failed', { op: name, error: e });
				out.enqueue(frame('error', { code: e instanceof OpError ? e.code : 'internal' }));
			}
			out.close();
		}
	});
	return new Response(body, {
		headers: {
			'content-type': 'text/event-stream; charset=utf-8',
			'cache-control': 'no-cache, no-transform',
			'x-accel-buffering': 'no'
		}
	});
}

export const streamRoutes = new Hono<AppEnv>().post('/:name', async (c) =>
	sseOp(c.req.param('name'), await c.req.json().catch(() => ({})), c.get('user'))
);
