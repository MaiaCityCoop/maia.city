<script lang="ts">
	// The foot of the League: how the ranking comes about, whose words these are, and the legal links.
	import LegalLinks from '../LegalLinks.svelte';
	import { type Founder, footnote } from './league';
	import { OPEN } from './open';

	let { sources = [] }: { sources?: Founder['sources'] } = $props();
</script>

<footer>
	<p class="text-sm">{footnote(OPEN)}</p>
	{#if sources.length}
		<p class="text-sm sources">
			<span>Sources:</span>
			{#each sources as [name, url] (url)}
				<a href={url} target="_blank" rel="noreferrer external">{name}</a>
			{/each}
		</p>
	{/if}
	<LegalLinks />
</footer>

<style>
	footer {
		padding-top: var(--space-5);
		text-align: center;
	}
	p {
		max-width: 42rem;
		margin: 0 auto;
		padding: 0 var(--space-5) var(--space-3);
		text-wrap: balance;
	}
	.sources {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-1) var(--space-4);
	}
</style>
