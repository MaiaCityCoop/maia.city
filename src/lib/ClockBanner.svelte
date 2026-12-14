<script lang="ts">
	// I-473: a stopped clock reaches whoever is signed in, on every page, not only the health card.
	import { API_URL } from './api';
	import { clockBanner } from './clock-banner';
	import { query } from './data.svelte';

	const health = query(
		async () => clockBanner(await (await fetch(`${API_URL}/health`, { cache: 'no-store' })).json()),
		{ every: 60_000 }
	);
</script>

{#if health.value}
	<p class="clock text-sm" role="alert">{health.value}</p>
{/if}

<style>
	.clock {
		margin: 0 0 var(--space-4);
		padding: var(--space-2) var(--space-3);
		background: var(--card-2);
		border: 1px solid var(--red);
		border-radius: var(--radius-sm);
		color: var(--red);
	}
</style>
