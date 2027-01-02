// The kernel (engine/kernel, Rust on wgpu), loaded once from the site's own files. It is built
// beside the app and not through its packer, so its types are written here.
import { resolve } from '$app/paths';
import { kernelFiles } from './files';

/** All that a kernel has on the GPU: free() gives it back at once. */
export type Gpu = { free(): void };
export type Kernel = {
	/** Corners and faces of each of its levels, the finest first. */
	part(id: number, corners: Float32Array[], faces: Uint32Array[]): void;
	material(id: number, wgsl: string, names: string[], values: Float32Array): void;
	light(
		height: number,
		turn: number,
		strength: number,
		warmth: number,
		sky: number,
		floor: number
	): void;
	/** No light: the kernel's own plain look. */
	look(
		light: string,
		names: string[],
		values: Float32Array,
		passes: string[],
		scales: Float32Array,
		levels: Uint32Array,
		/** A setting for whose 0 and 1 there are shaders of their own; empty: none. */
		apart: string
	): void;
	/** The same look with other settings, in the order of their names. */
	tune(values: Float32Array): void;
	/** camera: eye, look, field of view, brightness, the world's second. all: every level of every part,
	 * seen or not. */
	draw(
		width: number,
		height: number,
		camera: Float32Array,
		places: Float32Array,
		level: number,
		all: boolean
	): void;
	/** How many triangles the last picture had. */
	drawn(): number;
	/** Why the browser took the GPU away, once it has: nothing is drawn after that. */
	lost(): string | undefined;
	/** Calls back once the GPU has done everything it was given. */
	finished(done: () => void): void;
	/** The milliseconds of each pass of a picture not long ago: the sun's, the scene's, the look's. Empty
	 * where the browser does not tell; 0 for a pass left out. */
	times(): Float32Array;
	/** Asked for once, at the start: a kernel that broke answers nothing any more. */
	gpu(): Gpu;
	free(): void;
};
type Module = {
	default: (from: { module_or_path: string }) => Promise<unknown>;
	Kernel: { open(canvas: HTMLCanvasElement): Promise<Kernel> };
};

let loaded: Promise<Module> | null = null;
async function load(): Promise<Module> {
	const { script, wasm } = kernelFiles(resolve('/'), __KERNEL__);
	const module = (await import(/* @vite-ignore */ script)) as Module;
	await module.default({ module_or_path: wasm });
	return module;
}

export async function openKernel(canvas: HTMLCanvasElement): Promise<Kernel> {
	if (!('gpu' in navigator))
		throw new Error('This browser has no WebGPU. A current Chrome, Edge or Safari has it.');
	loaded ??= load().catch((e) => {
		loaded = null;
		throw e;
	});
	return (await loaded).Kernel.open(canvas);
}
