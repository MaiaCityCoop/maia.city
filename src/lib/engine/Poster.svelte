<script lang="ts">
	// The picture on the card of a film or a world: a kept one, or words in its place. A live picture
	// for every card would hold as many worlds as there are cards.
	import type { Snippet } from 'svelte';
	import { blobUrl } from '../blobs';

	let {
		thumbnail,
		tall = false,
		children
	}: {
		/** The picture's hash. */
		thumbnail?: string;
		tall?: boolean;
		/** The words: each child is a line. */
		children: Snippet;
	} = $props();
	/** Without its picture a card says its words. The link ends after a minute, so each card asks. */
	const src = $derived(thumbnail && blobUrl(thumbnail).catch(() => null));
</script>

<span class="poster radius" class:tall aria-hidden="true">
	{@render children()}
	{#await src then link}
		{#if link}
			<img src={link} crossorigin="anonymous" alt="" />
		{/if}
	{/await}
</span>

<style>
	.poster {
		position: relative;
		/* The shape is that of the whole card, or the picture loses its edges. */
		box-sizing: border-box;
		container-type: inline-size;
		display: grid;
		align-content: center;
		aspect-ratio: 16 / 9;
		padding: var(--space-4);
		overflow: hidden;
		color: var(--paper);
		background: var(--ink);
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.tall {
		aspect-ratio: 9 / 16;
	}
	.poster > :global(span) {
		font: 800 11cqw / 1.05 var(--heading);
		letter-spacing: var(--tracking-tight);
		overflow-wrap: anywhere;
	}
	.tall > :global(span) {
		font: 800 19cqw / 1.05 var(--heading);
	}
</style>
