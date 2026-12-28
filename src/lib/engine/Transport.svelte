<script lang="ts">
	// Play, pause and any second of it, under every picture that moves. The no-inputs rule names this
	// file for its one slider (Samuel, 2026-12-28: load and play back).
	import Icon from '../Icon.svelte';
	import type { Clock } from './clock.svelte';

	let { clock, what }: { clock: Clock; what: string } = $props();
	const time = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

	function seek(second: number) {
		clock.playing = false;
		clock.go(second);
	}
</script>

<div class="transport">
	<button
		type="button"
		class="control"
		aria-label={clock.playing ? `Pause ${what}` : `Play ${what}`}
		onclick={() => (clock.playing = !clock.playing)}
	>
		<Icon name={clock.playing ? 'pause' : 'play'} size={18} />
	</button>
	<input
		type="range"
		aria-label={`Second of ${what}`}
		aria-valuetext={time(clock.second)}
		min={0}
		max={clock.length}
		step={0.05}
		value={clock.second}
		oninput={(e) => seek(e.currentTarget.valueAsNumber)}
	/>
	<span class="text-sm time">{time(clock.second)} / {time(clock.length)}</span>
</div>

<style>
	.transport {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
	}
	.control {
		width: 2.75rem;
		height: 2.75rem;
		display: grid;
		place-items: center;
	}
	input {
		width: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		min-height: 1.5rem;
		accent-color: var(--leaf);
	}
	.time {
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
</style>
