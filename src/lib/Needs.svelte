<script lang="ts">
	// I-448: the intents a card waits for, as chips that open them. It names three; the rest fold
	// into a count.
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import type { IntentCard } from './intents.svelte';
	import { waitText } from '../../api/shared';

	const MAX = 3;
	let {
		waits,
		label,
		onOpen
	}: {
		waits: NonNullable<IntentCard['waits']>;
		label: string;
		onOpen: (name: string) => void;
	} = $props();
</script>

<span class="needs" role="group" aria-label={label}>
	<Icon name="link" size={12} />
	{#each waits.slice(0, MAX) as w (w.name)}
		<Badge text={w.name} label="Open {waitText([w])}" onclick={() => onOpen(w.name)} />
	{/each}
	{#if waits.length > MAX}
		<Badge text={`+${waits.length - MAX}`} label="and {waitText(waits.slice(MAX))}" />
	{/if}
</span>

<style>
	.needs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		/* Wrapped chips keep their 32px tap areas apart. */
		gap: 0.25rem;
		row-gap: 0.85rem;
		color: var(--muted);
	}
</style>
