<script lang="ts">
	// One screen of the league: a picture from edge to edge, and what stands before it.
	import type { Snippet } from 'svelte';

	let {
		picture,
		id,
		first = false,
		children
	}: { picture: string; id?: string; first?: boolean; children: Snippet } = $props();
</script>

<section {id} class:first>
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
		padding: 7rem max(var(--space-4), 5vw) 4rem;
	}
	.first {
		align-items: end;
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
