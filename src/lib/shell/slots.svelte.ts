// The one app shell's slots. A view hands the shell what it shows around itself: a title for
// the top bar (detail views: the record's name; apps take theirs from apps.ts), the way back, and
// what goes in the left and right asides (sub-nav, tabs, filters, metadata). The shell draws them,
// the same way on every view: columns on a wide screen, slide-in drawers on a phone or tablet,
// opened from the bottom bar. No view draws its own header, aside or back button.
import type { Snippet } from 'svelte';
import type { BACK } from '../back';

export type Slots = {
	/** The top bar's title; omitted, the route's title from apps.ts. */
	title?: string;
	/** A detail view's way back: where it leads (its accessible name) and what it does. */
	back?: { to: keyof typeof BACK; onclick: () => void };
	left?: Snippet;
	right?: Snippet;
};

/** What the current view handed over (raw: kept as handed, so a view knows its own), and which
 *  drawer is open on a narrow screen. */
class ShellState {
	slots = $state.raw<Slots>({});
	drawer = $state<'left' | 'right' | null>(null);
}
export const shell = new ShellState();

/** Call once in a view's script: its slots follow its state and leave with it. */
export function useShell(get: () => Slots) {
	let mine: Slots = {};
	$effect(() => {
		mine = get();
		shell.slots = mine;
	});
	// No dependencies: this teardown runs only when the view leaves, not on each change above. A
	// view mounted after this one may already have handed over its own slots.
	$effect(() => () => {
		if (shell.slots !== mine) return;
		shell.slots = {};
		shell.drawer = null;
	});
}

/** The width below which the asides are drawers (Shell.svelte's breakpoint). */
export const NARROW = '(max-width: 1023px)';

/** Show an aside the view just filled (an opened record): on a narrow screen, slide it in. */
export function reveal(side: 'left' | 'right') {
	if (matchMedia(NARROW).matches) shell.drawer = side;
}
