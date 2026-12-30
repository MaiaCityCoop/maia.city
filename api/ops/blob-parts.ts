// A file too large for the memory, from fal into our storage: read in pieces once to know
// its hash, which is its name, and once more to keep it.
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { retry } from '../retry';
import { egress } from '../services';
import { OpError, type OpContext } from './registry';

type Asked = { kind: 'video'; piece: number; most: number };
type Part = { bytes: Uint8Array; type: string };
type Got = { res: Response; type: string; size: number | null; bytes?: Uint8Array };

/** One piece from `from` on. A server that knows no pieces answers with everything: then its body
 * is left for the caller to read. */
async function asked(url: string, from: number, a: Asked): Promise<Got> {
	const range = `bytes=${from}-${from + a.piece - 1}`;
	const res = await egress('fal', url, { redirect: 'error', headers: { range } });
	const type = (res.headers.get('content-type') ?? 'nothing').split(';')[0];
	const total = Number(res.headers.get('content-range')?.split('/')[1]);
	const size = (res.status === 206 ? total : Number(res.headers.get('content-length'))) || null;
	const wrong = !res.ok
		? `bad_input: that link answered ${res.status}`
		: !type.startsWith(`${a.kind}/`)
			? `bad_input: ${type} is no ${a.kind}`
			: (size ?? 0) > a.most && 'too_large';
	if (wrong) {
		await res.body?.cancel();
		throw new OpError(400, wrong);
	}
	if (res.status !== 206) return { res, type, size };
	if (!size) throw new Error('fal answered a piece without the whole size');
	return { res, type, size, bytes: new Uint8Array(await res.arrayBuffer()) };
}

/** A body in pieces of just `piece` bytes, the last one shorter. */
async function* cut(body: ReadableStream<Uint8Array>, piece: number, most: number) {
	let [left, all]: [Uint8Array[], number] = [[], 0];
	let held = 0;
	const reader = body.getReader();
	for (let got = await reader.read(); !got.done; got = await reader.read()) {
		const chunk = got.value;
		left.push(chunk);
		[held, all] = [held + chunk.length, all + chunk.length];
		if (all > most) {
			await reader.cancel();
			throw new OpError(400, 'too_large');
		}
		if (held < piece) continue;
		const bytes = new Uint8Array(Buffer.concat(left));
		let from = 0;
		for (; bytes.length - from >= piece; from += piece) yield bytes.subarray(from, from + piece);
		[left, held] = [[bytes.slice(from)], bytes.length - from];
	}
	if (held) yield new Uint8Array(Buffer.concat(left));
}

/** A file of fal's, piece by piece; a piece that breaks off is asked for again. */
export async function* fetchedParts(url: string, a: Asked): AsyncGenerator<Part> {
	const again = {
		...{ attempts: 3, baseMs: 250, maxMs: 4_000 },
		retryIf: (e: unknown) => !(e instanceof OpError)
	};
	for (let from = 0, size = 1; from < size; ) {
		const at = from;
		const got = await retry(() => asked(url, at, a), again);
		const { type, bytes } = got;
		if (!bytes) {
			if (from) throw new OpError(400, 'bad_input: that link changed while it was read');
			if (!got.res.body) return;
			for await (const part of cut(got.res.body, a.piece, a.most)) yield { bytes: part, type };
			return;
		}
		if (!bytes.length) throw new Error('fal answered an empty piece');
		size = got.size ?? 0;
		yield { bytes, type };
		from += bytes.length;
	}
}

/** Stores a file by its BLAKE3 hash (once). `parts` reads it from its beginning, each time. */
export async function storeParts(ctx: OpContext, parts: () => AsyncIterable<Part>) {
	const read = async function* (is: { hash: string; size: number; type: string }) {
		const sum = blake3.create();
		for await (const { bytes, type } of parts()) {
			sum.update(bytes);
			is.size += bytes.length;
			is.type = type;
			yield bytes;
		}
		is.hash = bytesToHex(sum.digest());
	};
	const first = { hash: '', size: 0, type: '' };
	for await (const _ of read(first));
	if (!first.size) throw new OpError(400, 'bad_input: that link is empty');
	const { hash, size, type } = first;
	const [known] = await ctx.db.query('SELECT 1 FROM blob WHERE hash = $1', [hash]);
	if (known) return { hash, size };
	const same = async function* () {
		const now = { hash: '', size: 0, type: '' };
		yield* read(now);
		// Nothing is kept under a hash that is not its own.
		if (now.hash !== hash) throw new OpError(400, 'bad_input: that link changed while it was read');
	};
	await ctx.files.putParts(`blobs/${hash}`, same(), type);
	await ctx.db.query(
		`INSERT INTO blob (hash, size, content_type, created_by) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (hash) DO NOTHING`,
		[hash, size, type, ctx.user.id]
	);
	return { hash, size };
}
