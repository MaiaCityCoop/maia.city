<script lang="ts">
	// The one number a hand can change in the engine's apps: a setting of an asset or the second of
	// a film. The no-inputs rule names this file (Samuel, 2026-12-28: config toggles, playback).
	let {
		label,
		value,
		min,
		max,
		step,
		bare = false,
		shown = String(Math.round(value * 1000) / 1000),
		onValue
	}: {
		label: string;
		value: number;
		min: number;
		max: number;
		step: number;
		/** Without its words, which are then only spoken. */
		bare?: boolean;
		shown?: string;
		onValue: (value: number) => void;
	} = $props();
	/** From 0 to 1 in one step is a switch. */
	const isSwitch = $derived(min === 0 && max === 1 && step === 1);
</script>

{#if isSwitch}
	<label class="switch text-sm">
		<input
			type="checkbox"
			checked={value > 0.5}
			onchange={(e) => onValue(Number(e.currentTarget.checked))}
		/>
		<span>{label}</span>
	</label>
{:else}
	<label class="text-sm">
		{#if !bare}
			<span class="words"><span>{label}</span><output>{shown}</output></span>
		{/if}
		<input
			type="range"
			aria-label={label}
			aria-valuetext={shown}
			{min}
			{max}
			{step}
			{value}
			oninput={(e) => onValue(e.currentTarget.valueAsNumber)}
		/>
	</label>
{/if}

<style>
	label {
		display: grid;
		gap: var(--space-1);
		width: 100%;
	}
	.switch {
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-2);
	}
	.words {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
	}
	output {
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	input {
		accent-color: var(--leaf);
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		min-height: 1.5rem;
	}
	input[type='range'] {
		width: 100%;
	}
</style>
