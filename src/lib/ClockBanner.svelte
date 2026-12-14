<script lang="ts">
	// I-473: a stopped clock reaches whoever is signed in, on every page, not only the health card.
	// no loading state: the banner stays empty until there is something to say; a page never waits on it.
	import { API_URL } from './api';
	import { bannerText, clockBanner } from './clock-banner';
	import { query } from './data.svelte';

	const health = query(
		async () => {
			const res = await fetch(`${API_URL}/health`, { cache: 'no-store' });
			if (!res.headers.get('content-type')?.includes('json'))
				throw new Error(`/health ${res.status}`);
			return clockBanner(await res.json());
		},
		{ every: 60_000 }
	);
	const text = $derived(bannerText(health));
</script>

{#if text}
	<p class="clock text-sm" role="alert">{text}</p>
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
