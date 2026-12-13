// I-169: the one way an adapter reads a link. A pasted URL is fetched by our server, so it may
// only reach the public internet: egress('web') checks every address it dials and every redirect
// (I-307, api/services/address.ts); here, 10 s and 5 MB at most. Tests inject a fake, so
// no test touches the network.
import { egress, NotPublic } from '../services';

export type Fetched = { status: number; url: string; contentType: string; bytes: Uint8Array };
export type Get = (url: string, headers?: Record<string, string>) => Promise<Fetched>;

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const USER_AGENT = 'MaiaCityBot/1.0 (+https://maia.city)';

/** A refusal or failure reading a link; the op reports its message. */
export class NetError extends Error {}

async function readCapped(res: Response): Promise<Uint8Array> {
	const reader = res.body?.getReader();
	if (!reader) return new Uint8Array();
	const parts: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.length;
		if (size > MAX_BYTES) {
			await reader.cancel();
			throw new NetError('too_large');
		}
		parts.push(value);
	}
	const out = new Uint8Array(size);
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

/** The real GET: public addresses only, each redirect dialled and checked again by egress. */
export const guardedGet: Get = async (address, headers = {}) => {
	const url = new URL(address);
	if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new NetError('not_http');
	const res = await egress('web', url, {
		signal: AbortSignal.timeout(TIMEOUT_MS),
		headers: { 'user-agent': USER_AGENT, 'accept-language': 'en', ...headers }
	}).catch((e) => {
		throw new NetError(e instanceof NotPublic ? e.message : 'unreachable: no answer from the site');
	});
	const contentType = res.headers.get('content-type') ?? 'application/octet-stream';
	return {
		status: res.status,
		url: res.url || url.href,
		contentType,
		bytes: await readCapped(res)
	};
};

export const textOf = (f: Fetched) => new TextDecoder().decode(f.bytes);
