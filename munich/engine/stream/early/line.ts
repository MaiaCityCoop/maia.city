// The line all of the map comes over while somebody walks already. The tiles around them go before
// everything else, so of the large files only one is on its way at a time. And nobody waits for
// them, so a net that drops makes them late and nothing else.
import { load } from '../../../city/pack';
import { isLost } from '../lost';

/** Milliseconds until a file that did not come is asked for again: after each miss longer. */
const [SOON, LATE] = [2000, 32_000];

/** Waits so long, or until the net is back. */
const patience = (ms: number): Promise<void> =>
	new Promise((done) => {
		const over = () => {
			clearTimeout(waiting);
			globalThis.removeEventListener?.('online', over);
			done();
		};
		const waiting = setTimeout(over, ms);
		globalThis.addEventListener?.('online', over);
	});

/** Asks until it comes; only what no host has any more fails. `late` hears of the first miss. */
export async function patiently<T>(
	ask: () => Promise<T>,
	waits = patience,
	late: () => void = () => {}
): Promise<T> {
	for (let ms = SOON; ; ms = Math.min(ms * 2, LATE)) {
		try {
			return await ask();
		} catch (why) {
			if (isLost(why)) throw why;
			if (ms === SOON) late();
			await waits(ms);
		}
	}
}

/** Misses in a row, while there is a net, after which a script is gone: a minute's worth. */
const MISSES = 5;

/** The same for a script. No browser says why one did not come, and some never ask a second time; so
 * one that stays away while the net is there belongs to a release that is over. */
export function script<T>(
	ask: () => Promise<T>,
	waits = patience,
	online = () => navigator.onLine !== false
): Promise<T> {
	let misses = 0;
	return patiently(async () => {
		try {
			return await ask();
		} catch (why) {
			misses = online() ? misses + 1 : 0;
			throw misses > MISSES ? new Error('the script answered 404', { cause: why }) : why;
		}
	}, waits);
}

/** Fetches as `load` does, one file after the other. */
export function inLine(by: typeof load = load, waits = patience): typeof load {
	let last: Promise<unknown> = Promise.resolve();
	return <M>(url: string) => {
		const own = last.then(() => patiently(() => by<M>(url), waits));
		// The next one comes all the same: whoever asked for this hears that it did not.
		last = own.catch(() => {});
		return own;
	};
}
