<script lang="ts">
	// The Playground: every world there is, each a card with its picture that opens it. Nothing of a
	// world is loaded before somebody picks it.
	import Card from '../brand/Card.svelte';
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
			<Card as="button" class="world" onclick={() => (open = { id, title })}>
				<Poster {thumbnail}><span>{title}</span></Poster>
				<span class="title text-lg">{title}</span>
			</Card>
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
	.grid :global(.world) {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		padding: var(--space-3);
		text-align: left;
	}
	.title {
		font-family: var(--heading);
		font-weight: 600;
		color: var(--ink);
	}
</style>
