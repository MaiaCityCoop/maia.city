<script lang="ts">
	// What a character thinks, over the film's picture: words, so the GPU has no work with them.
	import { fade } from 'svelte/transition';
	import type { Line, Voices } from './film';

	let { line, voices = {} }: { line?: Line; voices?: Voices } = $props();
	const id = $derived(line?.id);
	const voice = $derived(line && voices[line.voice]);
</script>

<div class="lines">
	{#key id}
		{#if line}
			<p style:color={voice?.color} transition:fade={{ duration: 280 }}>
				<span class="who">{voice?.name}:</span>
				{line.text}
			</p>
		{/if}
	{/key}
</div>

<style>
	.lines {
		position: absolute;
		inset: auto 8% var(--lines, 7%);
		transition: bottom 0.3s;
		display: grid;
		justify-items: center;
		align-items: end;
		pointer-events: none;
		container-type: inline-size;
	}
	p {
		grid-area: 1 / 1;
		margin: 0;
		font-size: var(--text-md);
		font-style: italic;
		font-weight: 600;
		line-height: 1.3;
		text-align: center;
		text-wrap: balance;
		text-shadow:
			0 0 0.12em black,
			0 0 0.3em black,
			0 0.05em 0.5em black;
	}
	@container (min-width: 36rem) {
		p {
			font-size: var(--text-2xl);
		}
	}
	/* The colour says it to those who see it. */
	.who {
		position: absolute;
		clip-path: inset(50%);
	}
</style>
