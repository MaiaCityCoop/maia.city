// A place is built on the page, a few milliseconds a frame. What takes seconds and needs no page the
// worker does (builders.ts): then the builder yields the promise of it, the page has its frames to
// itself, and the builder goes on with what has come.

/** Any builder that may wait; `turn` works a piece of it off beside the picture (render/arrival.ts). */
export async function raised<T>(
	work: Generator<unknown, T>,
	turn: (work: Iterator<unknown>) => Promise<void>
): Promise<T> {
	let next = () => work.next();
	for (;;) {
		const now: { ended?: { value: T }; waits?: Promise<unknown> } = {};
		await turn(
			(function* () {
				for (;;) {
					const { done, value } = next();
					next = () => work.next();
					if (done) return void (now.ended = { value });
					if (value instanceof Promise) return void (now.waits = value);
					yield;
				}
			})()
		);
		if (now.ended) return now.ended.value;
		try {
			const came = await now.waits;
			next = () => work.next(came as never);
		} catch (why) {
			next = () => work.throw(why);
		}
	}
}

/** What the worker has made of a question, for a builder: `yield* asked(...)`. Nothing if nobody was
 * asked or the worker has stopped, and then the builder does it by itself. */
export function* asked<T>(answer: Promise<T> | undefined): Generator<unknown, T | undefined> {
	return answer && ((yield answer.catch(() => undefined)) as T | undefined);
}
