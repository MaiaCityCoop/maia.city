// When the page may open itself anew. Its address holds the place, the hour and the weather, so
// whoever looks goes on where they stood. A tab that still runs the last version finds the next file
// gone; a card that slept has lost the walls, whose numbers were let go to save memory. Both are
// cured by opening the page again, once: whatever fails twice needs a person.

/** Within this many milliseconds the same reason does not open the page a second time. */
const SOON = 15 * 60_000;

export type Reason = 'files' | 'card';

/** Whether the page may open itself anew for this reason now; a yes is remembered in the tab. */
export function mayReopen(tab: Storage | undefined, why: Reason, now = Date.now()): boolean {
	const key = `munich.reopened.${why}`;
	try {
		const last = tab?.getItem(key);
		if (!tab || (last && now - Number(last) < SOON)) return false;
		tab.setItem(key, String(now));
		return tab.getItem(key) !== null;
	} catch {
		// Without a memory it could go round in circles.
		return false;
	}
}

/** A store of the browser, which may be switched off altogether. */
export function store(which: 'localStorage' | 'sessionStorage'): Storage | undefined {
	try {
		return globalThis[which];
	} catch {
		return undefined;
	}
}

let leaving = false;
let before: () => void = () => {};
/** For whoever begins to watch over the page: `then` is called when it is about to open itself
 * anew, which is no fall. */
export function onLeaving(then: () => void): void {
	leaving = false;
	before = then;
}
/** True once the page is on its way to opening again: what fails now needs no words. */
export const isLeaving = () => leaving;

export function reopen(address?: string): void {
	leaving = true;
	before();
	if (address && address !== location.href) {
		history.replaceState(history.state, '', address);
	}
	location.reload();
}

/** Opens the page anew if it may; says whether it does. */
export function renew(why: Reason): boolean {
	if (leaving) return true;
	if (!mayReopen(store('sessionStorage'), why)) return false;
	reopen();
	return true;
}

/** Now, or as soon as somebody looks: a tab in the background would only lose its card again. */
export function whenSeen(then: () => void): void {
	if (!document.hidden) then();
	else document.addEventListener('visibilitychange', then, { once: true });
}

/** Listens for parts of an older version that the server no longer has. */
export function watchVersion(): () => void {
	const missed = (event: Event) => {
		if (renew('files')) event.preventDefault();
	};
	addEventListener('vite:preloadError', missed);
	return () => removeEventListener('vite:preloadError', missed);
}
