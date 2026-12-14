<script lang="ts">
	// I-196: the one app shell every view is drawn in. The top bar is the logo and the route's
	// title, nothing else (no eyebrow, no description, no environment: that is in the account menu).
	// The left and right asides are the view's sub-nav, tabs, filters and metadata, handed over
	// through useShell: columns beside the content on a wide screen, drawers that slide in from
	// their side on a phone or tablet, opened from the bottom bar and closed by Escape, a tap on
	// the scrim or a second tap on their button. The bottom bar is the one home of back, the aside
	// buttons and the centre (the nav pill, or Sign in).
	import type { Snippet } from 'svelte';
	import Logo from '../Logo.svelte';
	import BottomBar from './BottomBar.svelte';
	import { shell } from './slots.svelte';
	import { chrome } from '../chrome.svelte';

	// I-473: clock is set for whoever is signed in; they see a stopped clock on every view. The
	// banner is its own chunk, so the first load does not grow; a chunk that cannot load says so.
	let {
		title,
		center,
		clock = false,
		children
	}: { title: string; center: Snippet; clock?: boolean; children: Snippet } = $props();
	const s = $derived(shell.slots);
	const banner = $derived(clock ? import('../ClockBanner.svelte') : null);

	// The legal links live in the account menu while the shell is up: the bottom bar holds that edge.
	$effect(() => {
		chrome.footer = false;
		return () => {
			chrome.footer = true;
		};
	});

	function key(e: KeyboardEvent) {
		if (e.key === 'Escape' && shell.drawer) shell.drawer = null;
	}
</script>

<svelte:window onkeydown={key} />

<header class="top card">
	<h1 class="text-xl"><Logo size="2rem" /> <span class="title">{s.title ?? title}</span></h1>
</header>

<div class="body" class:left={!!s.left} class:right={!!s.right}>
	{#if s.left}
		<aside class="side card l" class:open={shell.drawer === 'left'} aria-label="Navigation">
			{@render s.left()}
		</aside>
	{/if}
	<div class="content">
		{#if banner}
			{#await banner then b}
				<b.default />
			{:catch}
				<p class="error" role="alert">
					Whether the clock runs cannot be shown. Reload to try again.
				</p>
			{/await}
		{/if}
		{@render children()}
	</div>
	{#if s.right}
		<aside class="side card r" class:open={shell.drawer === 'right'} aria-label="Details">
			{@render s.right()}
		</aside>
	{/if}
</div>

{#if shell.drawer}
	<button
		type="button"
		class="scrim plain"
		aria-label="Close panel"
		onclick={() => (shell.drawer = null)}
	></button>
{/if}

<BottomBar {center} />

<style>
	/* I-40: the top bar stays in view while the page scrolls, under the bottom bar and the chat. */
	.top {
		position: sticky;
		top: 0.5rem;
		z-index: var(--z-header);
		display: flex;
		align-items: center;
		margin-bottom: 1rem;
		padding: 0.55rem 0.9rem;
	}
	h1 {
		margin: 0;
		display: flex;
		align-items: center;
		gap: 0.8rem;
		min-width: 0;
	}
	.title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* The content between its asides; a view that fits the screen (the board) keeps its height. */
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.25rem;
		align-items: start;
		flex: 1;
		min-height: 0;
	}
	.body.left {
		grid-template-columns: var(--aside-width) minmax(0, 1fr);
	}
	.body.right {
		grid-template-columns: minmax(0, 1fr) var(--details-width);
	}
	.body.left.right {
		grid-template-columns: var(--aside-width) minmax(0, 1fr) var(--details-width);
	}
	.content {
		min-width: 0;
		min-height: 0;
		height: 100%;
		display: flex;
		flex-direction: column;
	}
	/* One look for every aside: a card that stays in view beside the content. */
	.side {
		position: sticky;
		top: 5rem;
		max-height: calc(100dvh - 5rem - var(--bar-room));
		overflow-y: auto;
		box-sizing: border-box;
		padding: 1rem;
	}
	.scrim {
		display: none;
	}
	/* A phone or tablet: the asides leave the grid and slide in from their side as drawers. */
	@media (max-width: 1023px) {
		.body.left,
		.body.right,
		.body.left.right {
			grid-template-columns: minmax(0, 1fr);
		}
		.side {
			position: fixed;
			top: 0;
			bottom: 0;
			max-height: none;
			width: var(--drawer-width);
			z-index: var(--z-nav);
			/* a drawer meets the screen's edge: a square card */
			--card-radius: 0;
			padding: calc(1rem + env(safe-area-inset-top)) 1rem calc(var(--bar-room) + 1rem);
			/* closed, a drawer has no box: nothing reaches past the screen's edge (G-148) */
			display: none;
		}
		.side.l {
			left: 0;
		}
		.side.r {
			right: 0;
		}
		.side.open {
			display: block;
			animation: from-left 0.22s ease-out;
		}
		.side.r.open {
			animation-name: from-right;
		}
		.scrim {
			display: block;
			position: fixed;
			inset: 0;
			z-index: var(--z-pane-over);
			background: color-mix(in srgb, var(--shade) 35%, transparent);
		}
	}
	@keyframes from-left {
		from {
			transform: translateX(-105%);
		}
	}
	@keyframes from-right {
		from {
			transform: translateX(105%);
		}
	}
</style>
