// Files in a folder; downloads through HMAC-signed, expiring URLs, whole or a range of them.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, open, readFile, rename, rm, writeFile, type FileHandle } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { FileStore } from './types';

/** The first and last byte that a Range header asks for; null: it cannot be had. */
function rangeOf(header: string | null, size: number): [number, number] | null | undefined {
	const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? [];
	if (!from && !to) return undefined;
	const first = from ? Number(from) : Math.max(size - Number(to), 0);
	const last = from && to ? Math.min(Number(to), size - 1) : size - 1;
	return first <= last ? [first, last] : null;
}

const CHUNK = 256 * 1024;
/** From one byte to another; the file is closed when it is read or no longer wanted. */
const streamed = (file: FileHandle, start: number, end: number) => {
	let at = start;
	return new ReadableStream<Uint8Array>({
		async pull(c) {
			const chunk = new Uint8Array(Math.min(CHUNK, end + 1 - at));
			const { bytesRead } = await file.read(chunk, 0, chunk.length, at);
			at += bytesRead;
			if (bytesRead) c.enqueue(chunk.subarray(0, bytesRead));
			if (bytesRead && at <= end) return;
			await file.close();
			c.close();
		},
		cancel: () => file.close()
	});
};

/** A file, or the range asked for, read only as fast as it is taken. */
async function answer(path: string, type: string, range: string | null): Promise<Response> {
	const file = await open(path);
	const { size } = await file.stat();
	const asked = rangeOf(range, size);
	if (asked === null || !size) {
		await file.close();
		const headers = { 'content-type': type, 'content-range': `bytes */${size}` };
		return new Response(null, { status: size ? 416 : 200, headers });
	}
	const [start, end] = asked ?? [0, size - 1];
	const body = streamed(file, start, end);
	const headers: Record<string, string> = {
		...{ 'content-type': type, 'accept-ranges': 'bytes' },
		'content-length': String(end - start + 1)
	};
	if (asked) headers['content-range'] = `bytes ${start}-${end}/${size}`;
	return new Response(body, { status: asked ? 206 : 200, headers });
}

export function diskFiles(
	root: string,
	apiUrl: string
): FileStore & { serve(req: Request): Promise<Response | null> } {
	const signingKey = randomBytes(32);
	const sign = (key: string, exp: number) =>
		createHmac('sha256', signingKey).update(`${key}\n${exp}`).digest('base64url');
	const pathFor = (key: string) => {
		const p = normalize(join(root, key));
		if (!p.startsWith(normalize(root))) throw new Error('bad key');
		return p;
	};
	return {
		async put(key, body, contentType) {
			const p = pathFor(key);
			await mkdir(dirname(p), { recursive: true });
			await writeFile(p, body);
			await writeFile(`${p}.type`, contentType);
		},
		async putParts(key, parts, contentType) {
			const p = pathFor(key);
			const coming = `${p}.${randomBytes(6).toString('hex')}.part`;
			await mkdir(dirname(p), { recursive: true });
			try {
				await pipeline(parts, createWriteStream(coming));
				await writeFile(`${p}.type`, contentType);
				await rename(coming, p);
			} finally {
				await rm(coming, { force: true });
			}
		},
		async get(key) {
			try {
				return new Uint8Array(await readFile(pathFor(key)));
			} catch {
				return null;
			}
		},
		async remove(keys) {
			await Promise.all(
				keys
					.flatMap((key) => [pathFor(key), `${pathFor(key)}.type`])
					.map((p) => rm(p, { force: true }))
			);
		},
		async downloadUrl(key, expiresIn) {
			const exp = Math.floor(Date.now() / 1000) + expiresIn;
			return `${apiUrl}/files/${encodeURIComponent(key)}?exp=${exp}&sig=${sign(key, exp)}`;
		},
		async serve(req) {
			const url = new URL(req.url);
			const key = decodeURIComponent(url.pathname.replace(/^\/files\//, ''));
			const exp = Number(url.searchParams.get('exp'));
			const sig = Buffer.from(url.searchParams.get('sig') ?? '');
			const want = Buffer.from(sign(key, exp));
			const late = !exp || exp < Date.now() / 1000;
			if (late || sig.length !== want.length || !timingSafeEqual(sig, want)) return null;
			try {
				const p = pathFor(key);
				const type = await readFile(`${p}.type`, 'utf8').catch(() => 'application/octet-stream');
				return await answer(p, type, req.headers.get('range'));
			} catch {
				return null;
			}
		}
	};
}
