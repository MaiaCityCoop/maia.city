<script lang="ts">
	// The home of a signed-in person who is not an admin. I-159: it is the journey at their level
	// (passed in as children, the Journey's own chunk); the way to citizenship starts there and
	// nowhere else.
	import type { Snippet } from 'svelte';
	import Logo from './Logo.svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="home">
	<Logo size="3.4rem" class="mark" />
	{@render children()}
</div>

<style>
	.home {
		margin-top: 2rem;
		text-align: center;
	}
	.home :global(.mark) {
		margin: 0 auto;
	}
</style>
