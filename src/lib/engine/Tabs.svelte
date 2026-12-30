<script lang="ts" generics="Name extends string">
	// One of a few views of the same thing: a row of tabs, and the chosen one's panel under it.
	import type { Snippet } from 'svelte';

	let { label, names, panel }: { label: string; names: readonly Name[]; panel: Snippet<[Name]> } =
		$props();

	const uid = $props.id();
	let chosen = $state<Name | null>(null);
	const on = $derived(chosen ?? names[0]);
	const STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

	/** The arrows go from tab to tab, as everywhere; only the chosen one is in the Tab order. */
	function key(e: KeyboardEvent & { currentTarget: HTMLElement }) {
		const step = STEPS[e.key];
		if (!step) return;
		e.preventDefault();
		const to = (names.indexOf(on) + step + names.length) % names.length;
		chosen = names[to];
		(e.currentTarget.children[to] as HTMLElement).focus();
	}
</script>

<div role="tablist" aria-label={label} tabindex="-1" onkeydown={key}>
	{#each names as name (name)}
		<button
			type="button"
			role="tab"
			class="ghost text-sm"
			id={`${uid}-${name}`}
			aria-selected={name === on}
			aria-controls={`${uid}-panel`}
			tabindex={name === on ? 0 : -1}
			onclick={() => (chosen = name)}
		>
			{name}
		</button>
	{/each}
</div>
<div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${on}`}>
	{@render panel(on)}
</div>

<style>
	[role='tablist'] {
		display: flex;
		gap: var(--space-1);
		margin-bottom: var(--space-3);
	}
	button {
		flex: 1;
		padding: 0.4rem 0.5rem;
		text-align: center;
		justify-content: center;
		color: var(--ink-2);
	}
	button[aria-selected='true'] {
		background: var(--ink);
		color: var(--paper);
	}
</style>
