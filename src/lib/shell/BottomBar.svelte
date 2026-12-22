<script lang="ts">
	// I-196: the one bottom bar. Left to right: the left aside's button at the edge, back (detail
	// views, I-119) beside it (Samuel, 2026-12-09), the centre (the nav pill when signed in), the right
	// aside's button. The aside buttons show only on a phone or tablet, where the asides are drawers,
	// and only when the view has that aside. Every round button shares the pill's height and its
	// distance from the bottom. I-235: every button is the one dark control (brand.css). I-292:
	// an open drawer's button stays where it is, which is the drawer's outer bottom corner, and shows
	// an x. I-257: while a drawer is open (a phone or tablet) the pill is hidden, so nothing covers
	// the drawer, and back hides where it would sit on the open drawer (drawerCovers).
	import type { Snippet } from 'svelte';
	import { BACK } from '../back';
	import Icon from '../Icon.svelte';
	import { drawerCovers, drawerToggle } from './drawer-tab';
	import { shell } from './slots.svelte';

	let { center }: { center: Snippet } = $props();
	const s = $derived(shell.slots);
	const covers = $derived(drawerCovers(shell.drawer, !!s.left));
	const toggle = (side: 'left' | 'right') => (shell.drawer = shell.drawer === side ? null : side);
</script>

<div class="bar">
	<div class="edge start" class:back-covered={covers.back}>
		{#if s.left}
			{@const t = drawerToggle('left', shell.drawer)}
			<button
				type="button"
				class={t.class}
				aria-label="Navigation"
				aria-expanded={shell.drawer === 'left'}
				onclick={() => toggle('left')}
			>
				<Icon name={t.icon} size={t.size} />
			</button>
		{/if}
		{#if s.back}
			{@const go = s.back.onclick}
			<button type="button" class="round control" aria-label={BACK[s.back.to]} onclick={go}>
				<Icon name="back" size={20} />
			</button>
		{/if}
	</div>
	<div class="center" class:covered={covers.center}>{@render center()}</div>
	<div class="edge end">
		{#if s.right}
			{@const t = drawerToggle('right', shell.drawer)}
			<button
				type="button"
				class={t.class}
				aria-label="Details"
				aria-expanded={shell.drawer === 'right'}
				onclick={() => toggle('right')}
			>
				<Icon name={t.icon} size={t.size} />
			</button>
		{/if}
	</div>
</div>

<style>
	.bar {
		position: fixed;
		left: max(0.6rem, env(safe-area-inset-left));
		right: max(0.6rem, env(safe-area-inset-right));
		bottom: 1rem;
		margin-bottom: var(--pill-safe);
		height: var(--pill-height);
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 0.5rem;
		/* above an open drawer, so its button closes it again */
		z-index: var(--z-nav-menu);
		/* Only the buttons take taps: the content shows and scrolls between them. */
		pointer-events: none;
	}
	.bar > * {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.bar > * > :global(*) {
		pointer-events: auto;
	}
	.end {
		justify-content: flex-end;
	}
	/* The shape only: colour, shadow and hover are the dark control's; the round corners are every
	   button's (--radius-pill on a square). */
	.round {
		width: var(--pill-height);
		height: var(--pill-height);
		padding: 0;
		border: 0;
		display: grid;
		place-items: center;
	}
	/* I-257: on the drawer layout an open drawer takes the bar's place where it covers it
	   (drawerCovers): the pill, and back where it would sit on the drawer. */
	@media (max-width: 1023px) {
		.covered,
		.back-covered > :not(.toggle) {
			visibility: hidden;
		}
	}
	/* A wide screen shows the asides beside the content: no buttons for them. */
	@media (min-width: 1024px) {
		.bar .toggle {
			display: none;
		}
	}
</style>
