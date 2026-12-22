<script lang="ts">
	// I-196: the one block of an aside: a heading, then what the view draws (a list, a chart).
	// I-326: AsideNav (tag nav) and AsideMeta are this block with their own content, so the
	// heading and the room between blocks are written once.
	import type { Snippet } from 'svelte';

	let {
		heading,
		tag = 'section',
		kind = 'aside-section',
		children
	}: {
		heading: string;
		tag?: 'section' | 'nav';
		/** The block's own class: aside-section, aside-nav or aside-meta. */
		kind?: string;
		children: Snippet;
	} = $props();
</script>

<svelte:element this={tag} class="aside-block {kind}" aria-label={heading}>
	<h2 class="text-sm">{heading}</h2>
	{@render children()}
</svelte:element>

<style>
	:global(.aside-block + .aside-block) {
		margin-top: 1.25rem;
	}
	h2 {
		margin: 0 0 0.4rem;
		font-family: var(--sans);
		font-weight: 600;
		color: var(--ink-2);
	}
</style>
