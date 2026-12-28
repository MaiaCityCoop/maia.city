// What the page says when something goes wrong, in one place: friendly, short, and what to do now.

/** A sentence, and the ways on it offers: the smallest version, or the same page once more; and for
 * a phone that closed even the smallest city, that one again or a fuller one. */
export type Said = { line: string; ways?: readonly ('lite' | 'again' | 'bare' | 'anew')[] };

export const said = {
	lost: { line: 'The graphics card is taking a short break. The city will be back in a moment.' },
	late: {
		line: 'The graphics card is still busy. The light version of the city asks much less of it.',
		ways: ['lite', 'again']
	},
	tired: {
		line: 'The graphics card is back, but it gave up twice. The light version is easier on it.',
		ways: ['lite', 'again']
	},
	files: {
		line: 'The city has just been renewed. Open the page again to see the new one.',
		ways: ['again']
	},
	missing: {
		line: 'A piece of the city did not arrive. Trying again usually brings it.',
		ways: ['again']
	},
	offline: {
		line: 'There is no connection right now. The city needs one to unfold its map.',
		ways: ['again']
	},
	flat: {
		line: 'This browser cannot draw in 3D: it lacks WebGL 2. A current Firefox, Chrome, Edge or Safari can.'
	},
	broken: {
		line: 'Something in the city got stuck. Opening it again usually helps.',
		ways: ['again', 'lite']
	},
	closed: {
		line: 'The city was too much for this phone, so the browser closed it. Nothing more opens until you choose.',
		ways: ['bare', 'anew']
	}
} satisfies Record<string, Said>;
export type Ending = keyof typeof said;

/** On the way in, once, to whoever comes with a phone. It lies on the picture, so it is short. */
export const PHONE = 'Your thumbs walk. A computer shows more of the city.';

/** To whoever comes back after a phone has closed the city, by what it could not hold. */
export const FELL = {
	full: 'The whole city was too much for this device. Now it comes in parts, wherever you go.',
	pocket: 'The city was too much for this device, so a smaller one opens now.',
	soft: 'It was too much for this device, so it is a little less sharp now.'
};
/** Beside the button that opens the page anew at a place this small city was built without; and what
 * it says while the page is about to do so by itself. */
export const LOADS = 'Load here:';
export const LOADING = 'Loading:';
/** What is missing where only trees and houses are. */
export const AROUND = 'the city around you';
/** On the empty Theresienwiese: brings the autumn, and with it the fair. */
export const FAIR_OPENS = 'Open the Oktoberfest';

/** Files of an old version are gone from the server once a new one is out. */
const GONE = /answered (404|410)|dynamically imported module|importing a module script/i;
const AWAY = /answered \d|failed to fetch|networkerror|load failed/i;

/** Which ending an error means. `draws` is whether this browser has WebGL 2 at all. */
export function whyOf(error: unknown, draws: boolean, online: boolean): Ending {
	if (!draws) return 'flat';
	const text = error instanceof Error ? error.message : String(error);
	if (!online) return 'offline';
	if (GONE.test(text)) return 'files';
	return AWAY.test(text) ? 'missing' : 'broken';
}
