// When an open tab switches to a new release. SvelteKit detects the new version
// (`updated.current` from $app/state); this is only the rule for when to load it, so a tab never
// shows an old board for long and nobody loses what they are typing.

export type ReloadState = {
	/** SvelteKit found a newer version than the one running. */
	updated: boolean;
	/** The tab is in the background (document.hidden). */
	hidden: boolean;
	/** The person is moving to another view right now. */
	navigating: boolean;
	/** Something open would be lost by a reload (the avenMAIA chat). */
	busy: boolean;
};

/** Reload once a new version is out: on the next navigation, or while nobody looks; never mid-chat. */
export function shouldReload(s: ReloadState): boolean {
	if (!s.updated || s.busy) return false;
	return s.navigating || s.hidden;
}

const TRIED = 'maia-release-tried';
type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Whether somebody who opens the app or comes back to it should get another release first: the page
 * they were given may be ten minutes old. Once only, until a page that is new has been seen. */
export async function arrivesAtNew(check: () => Promise<boolean>, kept: Kept): Promise<boolean> {
	// Offline, or no answer: what is here goes on working, and the next arrival asks again.
	const newer = await check().catch(() => null);
	if (newer === null) return false;
	if (!newer) {
		kept.removeItem(TRIED);
		return false;
	}
	if (kept.getItem(TRIED)) return false;
	kept.setItem(TRIED, '1');
	return true;
}
