// The files a request to fal names, on its way in or out, taken into our storage by their hash.
import { config } from '../config';
import { egress } from '../services';
import { storeBlob } from './blob-store';
import type { OpContext } from './registry';

const { maxFile } = config.fal;
export type File = { path: string; hash?: string; url?: string; type: string; size?: number };
type Link = { path: string; url: string };

/** Where an input or output names files of fal's. */
export function links(value: unknown, path = ''): Link[] {
	if (typeof value === 'string')
		return /^https:\/\/([\w-]+\.)*fal\.media\//.test(value) ? [{ path, url: value }] : [];
	if (!value || typeof value !== 'object') return [];
	return Object.entries(value).flatMap(([k, v]) => links(v, path ? `${path}.${k}` : k));
}

const KEPT = /^(audio|video|image|model)\/(?!svg)|^application\/(octet-stream|zip)$/;
/** One file, taken into our storage; one too big or of another kind stays a link of fal's. */
export async function keep(ctx: OpContext, { path, url }: Link): Promise<File> {
	const res = await egress('fal', url, { redirect: 'error' });
	if (!res.ok) throw new Error(`fal's file answered ${res.status}`);
	const type = (res.headers.get('content-type') ?? 'nothing').split(';')[0];
	if (!KEPT.test(type) || Number(res.headers.get('content-length')) > maxFile) {
		await res.body?.cancel();
		return { path, url, type };
	}
	const bytes = new Uint8Array(await res.arrayBuffer());
	if (bytes.length > maxFile) return { path, url, type, size: bytes.length };
	return { path, hash: await storeBlob(ctx, bytes, type, maxFile), type, size: bytes.length };
}

/** All files of an old request, with the links they had; fal deletes files, and then only the link is left. */
export async function keepOld(ctx: OpContext, value: unknown): Promise<File[]> {
	const files: File[] = [];
	for (const link of links(value)) {
		const head = await egress('fal', link.url, { method: 'HEAD', redirect: 'error' });
		const gone = head.status === 404 || head.status === 410;
		files.push(gone ? { ...link, type: 'gone' } : { ...(await keep(ctx, link)), url: link.url });
	}
	return files;
}
