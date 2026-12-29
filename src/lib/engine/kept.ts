// The files a film is made of, sounds and pictures, kept on this device: a file under its hash never
// changes, so it is fetched once and not again with every visit.
import { blobUrl } from '../blobs';

const KEPT = 'maia-sounds';
/** So many stay; the oldest go first. */
const MOST = 300;

const at = (hash: string) => `/sound/${hash}`;
/** A browser that keeps nothing, as in a private window, has none: then a file is fetched. */
const shelf = () => globalThis.caches?.open(KEPT).catch(() => undefined);

export async function kept(hash: string): Promise<Blob> {
	const all = await shelf();
	// Not readable is the same as not kept: it is fetched.
	const here = await all?.match(at(hash)).catch(() => undefined);
	if (here) return here.blob();
	const res = await fetch(await blobUrl(hash));
	if (!res.ok) throw new Error(`A file of this film did not arrive (${res.status})`);
	const file = await res.blob();
	// No room to keep it: it is used all the same and fetched again next time.
	await all?.put(at(hash), new Response(file)).catch(() => {});
	return file;
}
export async function tidied() {
	const shelves = await shelf();
	const all = (await shelves?.keys()) ?? [];
	await Promise.all(all.slice(0, Math.max(all.length - MOST, 0)).map((r) => shelves?.delete(r)));
}
