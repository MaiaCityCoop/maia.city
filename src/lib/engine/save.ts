// A film as a video file: one picture after the other, each at full quality however long it takes,
// and none left out. What draws and what records is given; here is only the order of it.

/** Pictures a second. */
export const RATE = 60;
/** The largest a device can record is taken. */
export const SIZES = [
	[3840, 2160],
	[1920, 1080]
] as const;

/** What a file is written with. */
export type Kept = {
	/** The picture as it is shown now, at this second of the film. */
	add(second: number): Promise<void>;
	end(): Promise<Blob>;
	/** Nothing of it is wanted any more. */
	stop(): Promise<void>;
};

export const pictures = (seconds: number) => Math.max(Math.ceil(seconds * RATE - 1e-6), 1);

/** Seconds it will still take; null while too few pictures are made to tell. */
export function remains({ done, all }: { done: number; all: number }, ms: number): number | null {
	return done < 30 ? null : Math.round(((all - done) * ms) / done / 1000);
}

/** Looks at the first pictures: throws when `most` of them had not one pixel that is not black. */
export function lit(most: number): (pixels: Uint8ClampedArray) => void {
	let left = most;
	return (pixels) => {
		if (left <= 0) return;
		if (pixels.some((v, i) => i % 4 < 3 && v > 0)) left = 0;
		else if (--left === 0)
			throw new Error('This browser gives only black pictures to save. Nothing was saved.');
	};
}

/** The whole film; null if it was stopped. `draw` works a second out and answers what shows it, so
 * that the next one can be worked out while this one is recorded. */
export async function saved(film: {
	seconds: number;
	draw: (second: number) => Promise<() => void | Promise<void>>;
	kept: Kept;
	tell: (done: number) => void;
	signal?: AbortSignal;
}): Promise<Blob | null> {
	const { seconds, draw, kept, tell, signal } = film;
	const all = pictures(seconds);
	const work = (n: number) => {
		const next = n < all ? draw(n / RATE) : null;
		// Its failure is told when its turn comes.
		next?.catch(() => {});
		return next;
	};
	try {
		let next = work(0);
		for (let n = 0; n < all && next; n++) {
			const show = await next;
			if (signal?.aborted) break;
			next = work(n + 1);
			await show();
			await kept.add(n / RATE);
			tell(n + 1);
		}
		if (!signal?.aborted) return await kept.end();
	} catch (e) {
		// Why it ended is thrown below; that clearing up failed as well says nothing more.
		await kept.stop().catch(() => {});
		throw e;
	}
	await kept.stop();
	return null;
}
