// How often a view whose GPU went away is put up anew by itself.
const MOST = 3;
const WITHIN_MS = 5 * 60_000;

export class Again {
	#at: number[] = [];
	/** Whether it may be now; it counts as done if so. */
	may(now: number): boolean {
		this.#at = this.#at.filter((at) => now - at < WITHIN_MS);
		if (this.#at.length >= MOST) return false;
		this.#at.push(now);
		return true;
	}
}
