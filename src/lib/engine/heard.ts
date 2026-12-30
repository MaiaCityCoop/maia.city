// The sounds and videos a film is made of, kept on this device: what is under a hash never changes,
// so it is fetched once and not again with every visit.
import { blobUrl } from '../blobs';
import { RATE } from './mix';

const KEPT = 'maia-sounds';
/** So many stay; the oldest go first. */
const MOST = 300;
/** So many are fetched beside each other. */
const BESIDE = 6;

const at = (hash: string) => `/sound/${hash}`;
/** A browser that keeps nothing, as in a private window, has none: then a sound is fetched. */
const shelf = () => globalThis.caches?.open(KEPT).catch(() => undefined);

/** What is kept on this device already. */
async function here(kept: Cache | undefined, hash: string) {
	// Not readable is the same as not kept: it is fetched.
	const found = await kept?.match(at(hash)).catch(() => undefined);
	return found?.arrayBuffer();
}
export const keptHere = async (hash: string) => here(await shelf(), hash);

/** What a film needs, whole: from this device if it is kept here. */
export async function bytes(hash: string): Promise<ArrayBuffer> {
	const kept = await shelf();
	const mine = await here(kept, hash);
	if (mine) return mine;
	const res = await fetch(await blobUrl(hash));
	if (!res.ok) throw new Error(`A part of the film did not arrive (${res.status})`);
	const all = await res.arrayBuffer();
	// No room to keep it: it plays all the same and is fetched again next time.
	await kept?.put(at(hash), new Response(all.slice(0))).catch(() => {});
	return all;
}
async function tidied() {
	const kept = await shelf();
	const all = (await kept?.keys()) ?? [];
	await Promise.all(all.slice(0, Math.max(all.length - MOST, 0)).map((r) => kept?.delete(r)));
}

/** Reads what is not in `into` yet, in this order. One that does not arrive is asked for once more;
 * the others come in any case, and then the first failure is told. */
export async function gathered(hashes: string[], into: Map<string, AudioBuffer>): Promise<void> {
	const reads = new OfflineAudioContext(2, 1, RATE);
	const left = [...new Set(hashes)].filter((h) => !into.has(h));
	const failed: unknown[] = [];
	const one = async (hash: string) =>
		into.set(hash, await reads.decodeAudioData(await bytes(hash)));
	const hand = async () => {
		for (let hash = left.shift(); hash; hash = left.shift()) {
			const now = hash;
			await one(now).catch(() => one(now).catch((e) => failed.push(e)));
		}
	};
	await Promise.all(Array.from({ length: BESIDE }, hand));
	// What was not tidied now is tidied with the next film.
	void tidied().catch(() => {});
	if (failed.length) throw failed[0];
}
