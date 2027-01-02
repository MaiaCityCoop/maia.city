// What a picture over the whole screen needs from the browser, and when its controls are in the way.

/** How long nobody has to touch it before its controls go, in milliseconds. */
export const REST = 2500;

type Fillable = { requestFullscreen?: (how?: FullscreenOptions) => Promise<void> };

/** Asks for the real whole screen. False where there is none, as on an iPhone: the page has to do. */
export async function fills(node: Fillable) {
	if (!node.requestFullscreen) return false;
	return node.requestFullscreen({ navigationUI: 'hide' }).then(
		() => true,
		() => false
	);
}

export const hides = (is: { on: boolean; playing: boolean; still: number }) =>
	is.on && is.playing && is.still >= REST;

type Seen = { standalone?: boolean };

/** Whether the browser's own bars stay, whatever a page asks: an iPhone's Safari gives its whole
 * screen to videos only, and to pages opened from the Home Screen. */
export const bars = (node: Fillable, browser: object) =>
	!node.requestFullscreen && (browser as Seen).standalone === false;
