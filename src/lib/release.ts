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
