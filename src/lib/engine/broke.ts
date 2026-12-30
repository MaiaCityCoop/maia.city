/** What broke in the kernel, with what it had been asked: the browser's own words for a length that
 * does not fit are the same whether it was a shape, a picture or a program's answer. */
export const broke = (at: string, cause: Error) =>
	new Error(`The kernel broke (${at}): ${cause.message}`, { cause });

type Freed = { free(): void };
/** Leaves a kernel and gives back its GPU. One that broke in the middle of something cannot be freed,
 * but its GPU can: a browser would keep all its pictures until it tidies up, and that may be too late. */
export function leave(kernel: Freed, gpu: Freed, broken: Error | null) {
	if (!broken) kernel.free();
	gpu.free();
}
