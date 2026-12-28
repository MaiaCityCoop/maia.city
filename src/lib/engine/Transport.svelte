<script lang="ts">
	// Play, pause and any second of it, under every picture that moves.
	import Icon from '../Icon.svelte';
	import type { Clock } from './clock.svelte';
	import Slider from './Slider.svelte';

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
	<Slider
		bare
		label={`Second of ${what}`}
		value={clock.second}
		min={0}
		max={clock.length}
		step={0.05}
		shown={time(clock.second)}
		onValue={seek}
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
	.time {
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
</style>
