// I-461: the front door. It keeps the environment's public address and forwards each request to the
// version the pointer names. It decides nothing else: no sign-in, no limits, no content. Built from
// the trusted checkout (delivery/front-door.ts), never from a release archive.
import {
	ANSWERED,
	FORWARDED,
	pathOf,
	PROOF,
	REFUSED,
	signProof,
	type Proof,
	type Version
} from '../api/door';

export type Active = Version & { slot: string; generation: string };
export type DoorHost = {
	key: string;
	/** The door's own bytes, so a delivery can tell whether it must be installed. */
	door: string;
	origin: string;
	/** The address of the function with this name. */
	address: (slot: string) => string;
	/** The pointer's row; null while no version was ever switched on. */
	read: () => Promise<Active | null>;
	send?: (url: string, init: RequestInit) => Promise<Response>;
	now?: () => number;
	pause?: (ms: number) => Promise<unknown>;
};

/** How long a pointer is used before it is read again, and how long if it cannot be read. */
export const READ_EVERY_MS = 1_000;
export const LAST_KNOWN_MS = 60_000;
/** A body this small that says its length is kept, so a refused request can be sent again. */
const KEEP_BYTES = 1024 * 1024;
const TRIES = 3;

/** Headers that belong to one connection only, or that the next one sets itself. */
const HOP =
	'connection keep-alive proxy-authenticate proxy-authorization proxy-connection te trailer transfer-encoding upgrade host content-length expect'.split(
		' '
	);

/** The pointer, read at most once a second; the last known one for a minute if it cannot be read. */
export function pointerCache(read: DoorHost['read'], now: () => number) {
	let known: { active: Active | null; at: number } | undefined;
	let tried = Number.NEGATIVE_INFINITY;
	let reading: Promise<void> | undefined;
	return async (again = false) => {
		if (again || now() - tried >= READ_EVERY_MS)
			reading ??= read()
				.then(
					(active) => void (known = { active, at: now() }),
					() => console.error('Pointer not read')
				)
				.finally(() => {
					tried = now();
					reading = undefined;
				});
		await reading;
		return known && now() - known.at <= LAST_KNOWN_MS ? known.active : null;
	};
}

const refuse = (status: number, error: string) =>
	Response.json(
		{ error },
		{ status, headers: { 'cache-control': 'no-store', 'retry-after': '1' } }
	);

/** The request as a version accepts it: the caller's headers, with nothing a caller could forge. */
export function forwarding(host: Pick<DoorHost, 'key' | 'origin'>, request: Request, to: Version) {
	const headers = new Headers(request.headers);
	const forwarded = Object.fromEntries(
		FORWARDED.map((name) => [name, request.headers.get(name)])
	) as Proof['forwarded'];
	const named = (request.headers.get('connection') ?? '').split(',').map((h) => h.trim());
	for (const name of [...HOP, ...FORWARDED, ...named]) if (name) headers.delete(name);
	for (const name of [...headers.keys()]) if (name.startsWith(PROOF)) headers.delete(name);
	// The public address compresses for the caller; between the two functions nothing is.
	headers.set('accept-encoding', 'identity');
	return (at: number) => {
		const { commit, bundle } = to;
		const path = pathOf(request.url);
		const { method } = request;
		const { key, origin } = host;
		headers.set(PROOF, signProof(key, { at, method, path, origin, commit, bundle, forwarded }));
		return headers;
	};
}

function returned(answer: Response) {
	const headers = new Headers(answer.headers);
	// fetch already unpacked a packed body, so its size and packing no longer describe it.
	if (headers.has('content-encoding')) headers.delete('content-length');
	for (const name of [
		'content-encoding',
		'connection',
		'keep-alive',
		'transfer-encoding',
		ANSWERED
	])
		headers.delete(name);
	return new Response(answer.body, { status: answer.status, headers });
}

export function createDoor(host: DoorHost) {
	const now = host.now ?? Date.now;
	const send = host.send ?? fetch;
	const pause = host.pause ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));
	const pointer = pointerCache(host.read, now);

	async function once(request: Request, active: Active, body: RequestInit['body']) {
		const init: RequestInit & { duplex: 'half' } = {
			method: request.method,
			headers: forwarding(host, request, active)(now()),
			body,
			redirect: 'manual',
			signal: request.signal,
			duplex: 'half'
		};
		return send(host.address(active.slot) + pathOf(request.url), init);
	}

	return async (request: Request): Promise<Response> => {
		let active = await pointer();
		if (new URL(request.url).pathname === '/door')
			return Response.json(
				{ door: host.door, active },
				{ status: active ? 200 : 503, headers: { 'cache-control': 'no-store' } }
			);
		const length = Number(request.headers.get('content-length') ?? Number.NaN);
		const keep = !request.body || length <= KEEP_BYTES;
		const body = request.body && keep ? await request.arrayBuffer() : request.body;
		for (let i = 0; active && i < (keep ? TRIES : 1); i++) {
			if (i) await pause(200);
			let answer: Response;
			try {
				answer = await once(request, active, body);
			} catch {
				// It may have run: never sent twice.
				return refuse(502, 'version_unreachable');
			}
			if (answer.headers.get(ANSWERED) === active.bundle) return returned(answer);
			await answer.body?.cancel();
			// Something else answers under this name. Only a refusal says that nothing ran.
			if (answer.status !== 421 || !answer.headers.has(REFUSED))
				return refuse(502, 'version_unreachable');
			active = await pointer(true);
		}
		return refuse(503, 'no_version');
	};
}
