// I-461: the call from the door to a version. Not fetch: that is a browser's, so it sets
// sec-fetch-mode (Better Auth then answered an agent's sign-in with JSON, not its redirect), adds
// accept, accept-language and user-agent, unpacks bodies and ends a stream that is silent for five
// minutes. Here every header and byte passes as it came.
import http from 'node:http';
import https from 'node:https';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';

export type Hop = {
	method: string;
	headers: Headers;
	/** Whole, if it may have to be sent again; as it arrives otherwise. */
	body: ArrayBuffer | ReadableStream<Uint8Array> | null;
	/** Ends the call when the caller leaves. */
	signal: AbortSignal;
};
const EMPTY = new Set([204, 205, 304]);

/**
 * Where the body ends is said here, for every method. Node says it for some only: a DELETE's body
 * went out unframed and was read as the next request on that connection. What the caller stated is
 * never passed on: a whole body has the length it has, a stream goes in chunks and may be any length.
 */
function framed(headers: Headers, body: Hop['body']) {
	const all = Object.fromEntries(headers);
	delete all['content-length'];
	delete all['transfer-encoding'];
	if (body instanceof ReadableStream) all['transfer-encoding'] = 'chunked';
	else if (body) all['content-length'] = String(body.byteLength);
	return all;
}

/** Sends it once and answers as soon as the headers are there. A redirect is an answer too. */
export function hop(url: string, { method, headers, body, signal }: Hop): Promise<Response> {
	const { request } = url.startsWith('https:') ? https : http;
	return new Promise((resolve, reject) => {
		const call = request(url, { method, headers: framed(headers, body), signal }, (got) => {
			const status = got.statusCode ?? 502;
			const told = new Headers();
			for (let i = 0; i < got.rawHeaders.length; i += 2)
				told.append(got.rawHeaders[i], got.rawHeaders[i + 1]);
			const empty = method === 'HEAD' || EMPTY.has(status);
			if (empty) got.resume();
			const stream = empty ? null : (Readable.toWeb(got) as unknown as ReadableStream<Uint8Array>);
			resolve(new Response(stream, { status, headers: told }));
		});
		call.on('error', reject);
		if (body instanceof ReadableStream)
			pipeline(Readable.fromWeb(body as unknown as WebStream), call).catch(reject);
		else call.end(body ? Buffer.from(body) : undefined);
	});
}
