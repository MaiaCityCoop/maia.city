// I-72: when an open tab switches to a new release. SvelteKit detects the new version
// (`updated.current` from $app/state); this is only the rule for when to load it, so a tab never
// shows an old board for long and nobody loses what they are typing.

import { getContext, setContext } from 'svelte';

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

/**
 * I-474: "Try again" on a view whose file did not load. A retry is a navigation: once a new
 * release is out the old file can never load again, so the page loads fresh by the rule above;
 * otherwise (offline a moment, the check itself failed) the file is fetched again.
 */
export async function retryView(r: {
	check: () => Promise<boolean>;
	/** Read after the check: a chat opened while it ran still counts. */
	busy: () => boolean;
	reload: () => void;
	again: () => void;
}) {
	const updated = await r.check().catch(() => false); // offline: not known to be new, so fetch again
	if (shouldReload({ updated, hidden: false, navigating: true, busy: r.busy() })) r.reload();
	else r.again();
}

const BUSY = Symbol('reload-busy');
/** I-474: the page says whether a reload now would lose something (the chat)… */
export const setReloadBusy = (busy: () => boolean) => setContext(BUSY, busy);
/** …and a view deep in it reads that; outside the page nothing is open to lose. */
export const reloadBusy = () => getContext<(() => boolean) | undefined>(BUSY) ?? (() => false);
