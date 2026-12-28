// Each frame looks at the city through the same window, moved by a part of a pixel: after a few of
// them every spot inside a pixel has been looked at, and together they know more than one picture
// with as many pixels ever could.
import type { PerspectiveCamera } from 'three';

/** After so many frames the spots come round again. Eight for each pixel of the screen that one
 * drawn pixel stands for, and there are four of those (Karis 2014, Halton's sequence). */
export const ROUND = 32;

const mirrored = (i: number, base: number): number => {
	let [sum, share] = [0, 1 / base];
	for (let n = i; n > 0; n = Math.floor(n / base), share /= base) sum += (n % base) * share;
	return sum;
};

/** Where the window lies in frame `i`, in pixels of the drawn picture from its place, each way less
 * than a half. Whatever row of sixteen one takes, it is spread evenly over the pixel. */
export function spotOf(i: number): [x: number, y: number] {
	const n = (i % ROUND) + 1;
	return [mirrored(n, 2) - 0.5, mirrored(n, 3) - 0.5];
}

/** Moves what a camera draws by so many pixels to the right and up. Only the picture moves: the
 * camera stands where it stood, and whoever asks it later must find it as it was (`straighten`). */
export function nudge(
	{ projectionMatrix, projectionMatrixInverse }: PerspectiveCamera,
	[x, y]: readonly [number, number],
	width: number,
	height: number
): void {
	const e = projectionMatrix.elements;
	e[8]! -= (2 * x) / width;
	e[9]! -= (2 * y) / height;
	projectionMatrixInverse.copy(projectionMatrix).invert();
}

/** Takes the nudge back. */
export const straighten = (camera: PerspectiveCamera): void => camera.updateProjectionMatrix();
