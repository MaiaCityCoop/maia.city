// I-66: lanes run side by side. inParallel runs f over items with at most `limit` in
// flight and returns the results in the items' order, whatever order they finish in. f also gets
// its lane (0 to limit - 1): no two calls in flight share one.
export async function inParallel<T, R>(
	items: T[],
	limit: number,
	f: (item: T, lane: number) => Promise<R>
): Promise<R[]> {
	const out = new Array<R>(items.length);
	let next = 0;
	const lane = async (_: unknown, n: number) => {
		while (next < items.length) {
			const i = next++;
			out[i] = await f(items[i], n);
		}
	};
	await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, lane));
	return out;
}
