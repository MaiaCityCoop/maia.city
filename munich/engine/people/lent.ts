// The pictures of far people that a small city has taken of its own, for whoever comes later. From
// where one is a picture, nobody sees whether an elbow lies on a board or beside it, and a second lot
// of them would weigh six megabytes.
import type { WebGLRenderTarget } from 'three';

let lent: WebGLRenderTarget | undefined;
export const lentPictures = (): WebGLRenderTarget | undefined => lent;
/** Lends them out; what it returns ends that, before they are given back. */
export function lend(pictures: WebGLRenderTarget): () => void {
	lent = pictures;
	return () => {
		if (lent === pictures) lent = undefined;
	};
}
