<script lang="ts">
	import '@fontsource-variable/bricolage-grotesque';
	import '@fontsource-variable/figtree';
	import '@fontsource-variable/jetbrains-mono';
	import '#lib/brand/brand.css';
	import favicon from '#lib/assets/mark.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Maia City</title>
</svelte:head>

<!-- The one container every route is drawn in; it never pans sideways (see .page). -->
<div class="page">{@render children()}</div>

<style>
	/* Never wider than the screen; what would stick out sideways is clipped, so no view
	   pans left and right on a phone. A wide part (the board's columns) scrolls in its own box.
	   clip, not hidden: it makes no scroll container, so sticky headers still work. */
	.page {
		box-sizing: border-box;
		padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left);
		min-height: 100svh;
		display: flex;
		flex-direction: column;
		width: 100%;
		max-width: 100vw;
		overflow-x: clip;
		/* Long words, paths and code names wrap instead of widening their box. */
		overflow-wrap: anywhere;
	}
	/* Opened from a phone's Home Screen the page reaches under the clock, which is white. */
	@media not (display-mode: browser) {
		.page::before {
			content: '';
			position: fixed;
			inset: 0 0 auto;
			height: env(safe-area-inset-top);
			z-index: var(--z-clock);
			background: var(--ink);
		}
	}
	.page > :global(main) {
		flex: 1;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
	}
</style>
