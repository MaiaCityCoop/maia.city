<script lang="ts">
	// The Playground: every world there is, each a card with its picture that opens it. Nothing of a
	// world is loaded before somebody picks it.
	import Playground from './Playground.svelte';
	import Poster from './Poster.svelte';
	import type { WorldData } from './scene';
	import { readingOf } from './viewed.svelte';

	const worlds = readingOf<WorldData>('world');
	let open = $state<{ id: string; title: string } | null>(null);
</script>

{#if open}
	<Playground id={open.id} title={open.title} back={() => (open = null)} />
{:else}
	{#if worlds.error}
		<p class="error" role="alert">{worlds.error}</p>
	{/if}
	<div class="grid" aria-busy={!worlds.value && !worlds.error}>
		{#each worlds.value ?? [] as { id, title, thumbnail } (id)}
			<Poster {title} {thumbnail} onclick={() => (open = { id, title })} />
		{:else}
			{#if !worlds.error}
				<p class="empty" role="status">
					{worlds.value
						? 'Nothing is here yet. Agents publish it through the MCP server.'
						: 'Loading…'}
				</p>
			{/if}
		{/each}
	</div>
{/if}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
		gap: var(--card-gap);
	}
</style>
