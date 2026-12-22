// An aside's button in the bottom bar: a round dark control with the panel icon.
// while its drawer is open it stays that round control in its own place, at the bar's edge, which
// is the drawer's outer bottom corner, and shows a cross.

export type Side = 'left' | 'right';
/** The icons it shows (each one an IconName of Icon.svelte). Kept here, not imported, so plain
 *  TypeScript (gates, tests) reads this file without the Svelte compiler, as apps.ts does. */
type ToggleIcon = 'x' | 'panel-left' | 'panel-right';
const PANEL = { left: 'panel-left', right: 'panel-right' } as const;

export function drawerToggle(
	side: Side,
	open: Side | null
): { class: string; icon: ToggleIcon; size: number } {
	const close = open === side;
	return { class: 'round control toggle', icon: close ? 'x' : PANEL[side], size: close ? 16 : 20 };
}

/** What an open drawer covers in the bottom bar on a phone or tablet. The centre (the nav
 *  pill) always; back where it would sit on the drawer: on the left one, and on the right one when
 *  it stands second, after the left aside's button. Alone at the edge beside the right drawer it
 *  stays. BottomBar hides what is covered only on the drawer layout. */
export function drawerCovers(
	open: Side | null,
	hasLeft: boolean
): { center: boolean; back: boolean } {
	return { center: open !== null, back: open === 'left' || (open === 'right' && hasLeft) };
}
