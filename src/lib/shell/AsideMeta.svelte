<script lang="ts">
	// I-196: the one metadata block of an aside: a heading, then label and value rows. A value may
	// be drawn by the view (a snippet) when it is more than text: a link, a status, a list.
	import type { Snippet } from 'svelte';
	import AsideSection from './AsideSection.svelte';

	export type MetaRow = { label: string; value: string | number | Snippet };
	let { heading, rows }: { heading: string; rows: MetaRow[] } = $props();
</script>

<AsideSection {heading} kind="aside-meta">
	<dl class="text-md">
		{#each rows.filter((r) => r.value !== '' && r.value !== null) as r (r.label)}
			<dt>{r.label}</dt>
			<dd>
				{#if typeof r.value === 'function'}
					{@render r.value()}
				{:else}
					{r.value}
				{/if}
			</dd>
		{/each}
	</dl>
</AsideSection>

<style>
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0.35rem 0.9rem;
	}
	dt {
		color: var(--ink-2);
	}
	dd {
		margin: 0;
		color: var(--ink);
	}
</style>
