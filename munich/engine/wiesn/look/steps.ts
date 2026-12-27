/** All of a long piece of work at once, for whoever has the time to wait for it. */
export function atOnce<T>(work: Generator<void, T>): T {
	for (;;) {
		const { done, value } = work.next();
		if (done) return value;
	}
}
