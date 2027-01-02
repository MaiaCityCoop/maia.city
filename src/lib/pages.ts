// Reads a paged list whole (api/ops/page.ts): a page shorter than what was asked for is the last.

/** The most that the lists read this way give at once. */
export const MOST = 500;

export async function everyPage<T>(
	ask: (page: { limit: number; cursor: string }) => Promise<T[]>,
	from = 0
): Promise<T[]> {
	const page = await ask({ limit: MOST, cursor: String(from) });
	return page.length < MOST ? page : [...page, ...(await everyPage(ask, from + MOST))];
}
