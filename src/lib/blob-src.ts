// When a stored image is asked for again (BlobImage); kept apart from the browser's API.
/**
 * The next address to show a stored image from, after `failures` tries went wrong: none
 * yet or one link that failed (a 60-second link that expired while a stored row was painted again)
 * asks live for a fresh one; a second failure gives up (null), and the caller shows its fallback.
 */
export const nextSrc = async (
	hash: string,
	failures: number,
	fresh: (hash: string) => Promise<string>
): Promise<string | null> =>
	// a link that cannot be had is no error to show: the caller draws its fallback instead
	failures > 1 ? null : fresh(hash).catch(() => null);
