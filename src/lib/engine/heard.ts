// The sounds a film is made of, ready to be mixed.
import { kept, tidied } from './kept';
import { RATE } from './mix';

/** So many are fetched beside each other. */
const BESIDE = 6;

/** Reads what is not in `into` yet, in this order. One that does not arrive is asked for once more;
 * the others come in any case, and then the first failure is told. */
export async function gathered(hashes: string[], into: Map<string, AudioBuffer>): Promise<void> {
	const reads = new OfflineAudioContext(2, 1, RATE);
	const left = [...new Set(hashes)].filter((h) => !into.has(h));
	const failed: unknown[] = [];
	const one = async (hash: string) =>
		into.set(hash, await reads.decodeAudioData(await (await kept(hash)).arrayBuffer()));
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
