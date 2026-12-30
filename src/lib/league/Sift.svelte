<script lang="ts">
	// What narrows the league's list: words, who somebody is for us, what they are good for, what
	// they are about.
	import MailSearch from '../MailSearch.svelte';
	import { KINDS, type Listed, type Sieve, topicsOf } from './backlog';
	import { CATEGORIES } from './league';

	let { list, by = $bindable() }: { list: Listed[]; by: Sieve } = $props();
	/** So many topics are offered; the search finds the others. */
	const TOPICS = 20;
	const topics = $derived(topicsOf(list).slice(0, TOPICS));
	const many = (of: (e: Listed) => boolean) => list.filter(of).length;
	const entries = <T extends object>(o: T) => Object.entries(o) as [keyof T, string][];
</script>

{#snippet pick(name: string, count: number, on: boolean, turn: () => void)}
	{#if count || on}
		<button type="button" class="chip" aria-pressed={on} onclick={turn}>{name} {count}</button>
	{/if}
{/snippet}

<div class="sift">
	<MailSearch
		label="Search the list by name, country or topic"
		hint="Search name, country or topic"
		value={by.q}
		onSearch={(q) => (by = { ...by, q })}
	/>
	<div class="row" role="group" aria-label="Who they are">
		{#each entries(KINDS) as [id, name] (id)}
			{@const on = by.kind === id}
			{@render pick(
				name,
				many((e) => e.kind === id),
				on,
				() => (by = { ...by, kind: on ? undefined : id })
			)}
		{/each}
	</div>
	<details>
		<summary class="text-sm">Good for and topics</summary>
		<div class="row" role="group" aria-label="Good for">
			{#each entries(CATEGORIES) as [id, name] (id)}
				{@const on = by.good === id}
				{@render pick(
					name,
					many((e) => e.categories.includes(id)),
					on,
					() => (by = { ...by, good: on ? undefined : id })
				)}
			{/each}
		</div>
		<div class="row" role="group" aria-label="Topics">
			{#each topics as [id, count] (id)}
				{@const on = by.topic === id}
				{@render pick(id, count, on, () => (by = { ...by, topic: on ? undefined : id }))}
			{/each}
		</div>
	</details>
</div>

<style>
	.sift {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.chip {
		border: 0;
		font: inherit;
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.chip[aria-pressed='true'] {
		background: var(--ink);
		color: var(--paper);
	}
	details .row {
		margin-top: var(--space-3);
	}
	summary {
		cursor: pointer;
	}
</style>
