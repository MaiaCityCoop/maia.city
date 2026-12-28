// A file that is gone for good. Every release gives the city's files new names and the host lets go
// of the old ones, so a tab that stays open longer than that asks for tiles nobody has any more. A
// line that drops for a moment looks different, and there it pays to ask again.

/** What a fetch says that found nothing: 'tiles/1023.bin answered 404' (city/pack.ts). A worker can
 * hand over the words of an error only, so the words are all there is to tell by. */
const GONE = /answered (404|410)\b/;
/** Some hosts answer a wrong address with a page, which is no file of the city either. */
const OTHER = /no file of the city/;

export const isLost = (why: unknown): boolean => {
	const says = String(why);
	return GONE.test(says) || OTHER.test(says);
};
/** For whoever can do without one of several files, but not without the line. */
export const unlessLost = (why: unknown): undefined => {
	if (!isLost(why)) throw why;
	return undefined;
};

/** Milliseconds before something that did not come is asked for again, and the longest that gets:
 * every time in vain it is twice as long. */
const [AGAIN, LONGEST] = [4000, 64_000];

/** What did not come, and when it may be asked for again. */
export class Tries {
	private readonly all = new Map<string, { times: number; at: number }>();
	private readonly gone = new Set<string>();

	missed(key: string, why: unknown, now: number): void {
		if (isLost(why)) {
			this.gone.add(key);
			return;
		}
		const times = this.all.get(key)?.times ?? 0;
		this.all.set(key, { times: times + 1, at: now + Math.min(AGAIN * 2 ** times, LONGEST) });
	}
	came(key: string): void {
		this.all.delete(key);
	}
	may(key: string, now: number): boolean {
		return !this.gone.has(key) && now >= (this.all.get(key)?.at ?? 0);
	}
	lost(key: string): boolean {
		return this.gone.has(key);
	}
	/** How many are gone for good. */
	get many(): number {
		return this.gone.size;
	}
	/** The net is back: whatever only failed is asked for at once. */
	forget(): void {
		this.all.clear();
	}
}
