<script lang="ts">
	// A short as one sees it before it plays: its cover, and a button nobody overlooks.
	import Icon from '../Icon.svelte';
	import type { Founder } from './league';
	import { OPEN } from './open';

	let { founder, href, label }: { founder: Founder; href?: string; label: string } = $props();
</script>

{#if href}
	<a class="film radius ringed" aria-label={label} {href}>
		<img src={founder.cover} alt="" loading="lazy" />
		{#if OPEN}
			<span class="play"><Icon name="play" /></span>
		{/if}
	</a>
{:else}
	<div class="film radius ringed"><img src={founder.cover} alt="" /></div>
{/if}

<style>
	.film,
	img {
		display: block;
	}
	img {
		width: 100%;
		border-radius: var(--radius);
		aspect-ratio: 9 / 16;
		object-fit: cover;
	}
	.play {
		position: absolute;
		left: 50%;
		top: 42%;
		translate: -50% -50%;
		display: grid;
		place-items: center;
		width: 32%;
		aspect-ratio: 1;
		border-radius: var(--radius-pill);
		background: var(--sun);
		color: var(--ink);
		box-shadow:
			0 0 0 5px var(--paper),
			var(--shadow);
		transition: scale 0.2s;
	}
	.play :global(svg) {
		width: 45%;
		height: 45%;
		fill: currentColor;
	}
	.film:is(:hover, :focus-visible) .play {
		scale: 1.08;
	}
</style>
