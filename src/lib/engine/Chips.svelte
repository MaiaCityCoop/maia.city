<script lang="ts">
	// A short choice in one line: which document, which part, which file.
	let {
		label,
		items
	}: {
		label: string;
		items: { key: string; label: string; on: boolean; pick: () => void }[];
	} = $props();
</script>

<div role="group" aria-label={label}>
	{#each items as i (i.key)}
		<button
			type="button"
			class="text-xs radius-pill"
			class:on={i.on}
			aria-pressed={i.on}
			onclick={i.pick}
		>
			{i.label}
		</button>
	{/each}
</div>

<style>
	div {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	button {
		padding: 0.25rem 0.65rem;
		background: color-mix(in srgb, var(--sand-2) 55%, transparent);
		text-align: left;
	}
	button:hover {
		background: var(--sand-2);
	}
	button.on {
		background: var(--ink);
		color: var(--paper);
	}
</style>
