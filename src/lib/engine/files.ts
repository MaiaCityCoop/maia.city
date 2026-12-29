/** Where the kernel's two files are. `made`: what they were made from (scripts/engine.ts). They keep
 * their names from release to release, so without it a browser gives a new page the old kernel. */
export const kernelFiles = (root: string, made: string) => ({
	script: `${root}engine/kernel.js?made=${made}`,
	wasm: `${root}engine/kernel_bg.wasm?made=${made}`
});
