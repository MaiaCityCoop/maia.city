<script lang="ts">
	// One screen of the league: a picture from edge to edge, and what stands before it.
	import type { Snippet } from 'svelte';

	let {
		picture,
		id,
		first = false,
		face = false,
		low = false,
		children
	}: {
		picture: string;
		id?: string;
		first?: boolean;
		/** Somebody looks out of it: up to a tablet's width what stands before it stays below. */
		face?: boolean;
		/** What stands before it stays at the bottom, in the middle, right above the nav pill. */
		low?: boolean;
		children: Snippet;
	} = $props();
</script>

<section {id} class:first class:face class:low>
	<img src={picture} alt="" loading={first ? 'eager' : 'lazy'} />
	{@render children()}
</section>

<style>
	section {
		position: relative;
		overflow: clip;
		box-sizing: border-box;
		min-height: 100svh;
		display: grid;
		align-items: center;
		padding: 7rem max(var(--space-4), 5vw) calc(4rem + var(--under, 0px));
	}
	.first {
		align-items: end;
	}
	@media (max-width: 1100px) {
		.face {
			align-items: end;
			padding-bottom: calc(var(--space-6) + var(--under, 0px));
		}
	}
	.low {
		align-items: end;
		justify-items: center;
		padding-bottom: calc(var(--space-5) + var(--under, 0px));
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
