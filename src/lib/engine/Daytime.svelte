<script lang="ts">
	// The hour of a world that has a day: from midnight to midnight, its light with it. The no-inputs
	// rule names this file for its one slider (the user, 2027-01-02: a slider from day to night).
	import Icon from '../Icon.svelte';

	let { hour = $bindable() }: { hour: number } = $props();
	const dark = $derived(hour < 6 || hour >= 20);
	const said = $derived.by(() => {
		const minutes = Math.round(hour * 4) * 15;
		const two = (n: number) => String(n).padStart(2, '0');
		return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
	});
</script>

<label class="day">
	<Icon name={dark ? 'moon' : 'sun'} size={18} />
	<input
		type="range"
		aria-label="Time of day"
		aria-valuetext={said}
		min={0}
		max={24}
		step={0.05}
		bind:value={hour}
	/>
	<span class="text-sm">{said}</span>
</label>

<style>
	.day {
		display: grid;
		grid-template-columns: auto minmax(5rem, 11rem) auto;
		align-items: center;
		gap: var(--space-2);
	}
	input {
		width: 100%;
		min-height: 2.75rem;
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		accent-color: var(--coral);
	}
	span {
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
</style>
