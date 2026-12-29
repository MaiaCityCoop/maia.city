<script lang="ts">
	// Play, pause and any second of it, under every picture that moves. The no-inputs rule names this
	// file for its one slider (Samuel, 2026-12-28: load and play back).
	import { playtime } from '../format';
	import Icon from '../Icon.svelte';
	import type { Clock } from './clock.svelte';
	import type { Sounding } from './sounding.svelte';
	import type { Whole } from './whole.svelte';

	let {
		clock,
		what,
		whole,
		sound
	}: { clock: Clock; what: string; whole: Whole; sound?: Sounding } = $props();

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
		aria-valuetext={playtime(clock.second)}
		min={0}
		max={clock.length}
		step={0.05}
		value={clock.second}
		oninput={(e) => seek(e.currentTarget.valueAsNumber)}
	/>
	<span class="text-sm time">{playtime(clock.second)} / {playtime(clock.length)}</span>
	{#if sound?.some}
		<button
			type="button"
			class="control"
			aria-label={sound.on ? 'Sound off' : 'Sound on'}
			onclick={() => (sound.on = !sound.on)}
		>
			<Icon name={sound.on ? 'sound' : 'silent'} size={18} />
		</button>
	{/if}
	<button
		type="button"
		class="control"
		aria-label={whole.on ? 'Leave fullscreen' : `Play ${what} in fullscreen`}
		onclick={() => (whole.on ? whole.leave() : whole.play())}
	>
		<Icon name={whole.on ? 'shrink' : 'expand'} size={18} />
	</button>
</div>

<style>
	.transport {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-auto-flow: column;
		grid-auto-columns: auto;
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
