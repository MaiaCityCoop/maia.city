<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';

	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<svelte:head><title>{title} · Maia City</title></svelte:head>

<main class="legal">
	<a class="back text-md" href={resolve('/')}>← Maia City</a>
	<h1>{title}</h1>
	{@render children()}
</main>

<style>
	.legal {
		max-width: 44rem;
		margin: 0 auto;
		padding: 3rem var(--space-5) 5rem;
		line-height: 1.6;
	}
	.back {
		color: var(--ink-2);
		text-decoration: none;
	}
	.legal :global(h2) {
		margin-top: 2rem;
	}
	.legal :global(h3) {
		margin-top: 1.4rem;
	}
</style>
