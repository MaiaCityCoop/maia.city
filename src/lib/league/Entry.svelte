<script lang="ts">
	// One entry of the backlog in full: what is known, the long summary with its sources, our note.
	import Button from '../brand/Button.svelte';
	import Markdown from '../Markdown.svelte';
	import { host, kindOf, type Listed, nameOf, STAGES } from './backlog';
	import { CATEGORIES } from './league';

	let {
		entry: e,
		loading,
		error,
		onback
	}: { entry: Listed; loading: boolean; error: string | null; onback: () => void } = $props();
</script>

<div class="back"><Button small onclick={onback}>Back to the list</Button></div>
<article class="panel">
	<h2 class="text-2xl">{nameOf(e)}</h2>
	{#if e.startup && e.founders}
		<p>{e.founders}</p>
	{/if}
	{#if e.line}
		<p class="text-lg">{e.line}</p>
	{/if}
	<p class="about text-sm">
		{#each e.categories as c (c)}
			<span class="chip">{CATEGORIES[c]}</span>
		{/each}
		{#if e.site}
			<a href={e.site} target="_blank" rel="noopener noreferrer external">{host(e.site)}</a>
		{/if}
		<span
			>{kindOf(e)} · {STAGES[e.stage]} · {e.country ?? 'Country open'} · from
			{e.by ?? 'somebody'}</span
		>
	</p>
	{#if e.topics.length}
		<p class="text-sm">{e.topics.join(' · ')}</p>
	{/if}
	{#if e.summary}
		<Markdown text={e.summary} />
	{:else if error}
		<p class="error" role="alert">{error}</p>
	{:else if loading}
		<p class="empty" role="status">Loading…</p>
	{:else}
		<p class="empty">No summary yet.</p>
	{/if}
	{#if e.note}
		<h3 class="eyebrow">Our note</h3>
		<p class="note text-md">{e.note}</p>
	{/if}
</article>

<style>
	.back {
		display: flex;
	}
	article {
		display: grid;
		gap: var(--space-3);
		max-width: 46rem;
		margin: var(--space-4) auto 0;
		padding: var(--space-5);
		overflow-wrap: anywhere;
	}
	:is(h2, h3, p) {
		margin: 0;
	}
	.about {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.note {
		white-space: pre-line;
	}
</style>
