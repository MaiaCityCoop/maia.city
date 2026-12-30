/** What broke in the kernel, with what it had been asked: the browser's own words for a length that
 * does not fit are the same whether it was a shape, a picture or a program's answer. */
export const broke = (at: string, cause: Error) =>
	new Error(`The kernel broke (${at}): ${cause.message}`, { cause });
