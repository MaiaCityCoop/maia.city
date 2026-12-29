// The photographs a look names, on their way to the GPU: each with its smaller copies, every one half
// as large as the one before, so that a wall far away is still and does not shimmer.
import type { Kernel } from './kernel';
import { kept } from './kept';
import { type Size, sizes } from './pace';

function drawn(from: CanvasImageSource, [w, h]: Size) {
	const canvas = new OffscreenCanvas(w, h);
	const on = canvas.getContext('2d');
	if (!on) throw new Error('This browser has no room for the pictures of this look');
	on.imageSmoothingQuality = 'high';
	on.drawImage(from, 0, 0, w, h);
	return canvas;
}

const isSmall = () => Math.min(screen.width, screen.height) < 600;

/** Fetches and reads them, and answers what gives them to a kernel, at once and without waiting. */
export async function photos(hashes: readonly string[]): Promise<(kernel: Kernel) => void> {
	const all = await Promise.all(hashes.map(async (h) => createImageBitmap(await kept(h))));
	const [first] = all;
	if (all.some((p) => p.width !== first.width || p.height !== first.height))
		throw new Error('The pictures of a look are all of one size');
	return (kernel) => {
		const copies = sizes([first.width, first.height], isSmall());
		kernel.pictures(...copies[0], all.length);
		for (const [which, picture] of all.entries()) {
			let from: CanvasImageSource = picture;
			for (const [halved, size] of copies.entries()) {
				const canvas = drawn(from, size);
				kernel.picture(which, halved, canvas);
				from = canvas;
			}
			picture.close();
		}
	};
}
