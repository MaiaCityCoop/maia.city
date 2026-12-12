/** I-379: the commits a commit message says it reverts, in order. */
export const revertedShas = (message: string): string[] =>
	[...message.matchAll(/This reverts commit ([0-9a-f]{40})/g)].map((m) => m[1]!);
