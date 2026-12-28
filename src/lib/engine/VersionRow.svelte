<script lang="ts">
	// One branch or one version in the version aside: a line to look at it, a button to compare.
	let {
		label,
		note = '',
		on,
		compared,
		pick,
		compare
	}: {
		label: string;
		note?: string;
		on: boolean;
		compared: boolean;
		pick: () => void;
		/** Left out where there is nothing to compare: it is what is in view. */
		compare?: () => void;
	} = $props();
</script>

<li class="radius-sm" class:on>
	<button
		type="button"
		class="ghost what text-sm"
		title={note ? `${label} (${note})` : label}
		aria-current={on ? 'true' : undefined}
		onclick={pick}
	>
		<span class="label">{label}</span>
		{#if note}
			<span class="hint text-xs">{note}</span>
		{/if}
	</button>
	{#if compare}
		<button
			type="button"
			class="ghost with text-xs"
			class:compared
			aria-pressed={compared}
			aria-label={`Compare with ${label}`}
			onclick={compare}
		>
			Compare
		</button>
	{/if}
</li>

<style>
	li {
		display: flex;
		align-items: center;
	}
	li.on {
		background: var(--paper);
	}
	.what {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		padding: 0.3rem 0.6rem;
	}
	.label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: inherit;
		font-weight: inherit;
	}
	.with {
		padding: 0.3rem 0.5rem;
		color: var(--ink-2);
	}
	.with.compared {
		background: var(--ink);
		color: var(--paper);
	}
</style>
