<script lang="ts">
	// Always four side by side, two by two on a phone. Until there are enough founders, the free
	// place is the visitor's own.
	import { resolve } from '$app/paths';
	import Film from './Film.svelte';
	import { type Founder, SHORTS } from './league';

	let {
		title,
		of,
		plain = false
	}: {
		title: string;
		of: Founder[];
		/** On a page of its own colour, without glass. */
		plain?: boolean;
	} = $props();
</script>

<section class="shorts" class:glass={!plain}>
	<h2 class="text-2xl">{title}</h2>
	<ul class="list">
		{#each of as founder (founder.id)}
			<li>
				<Film {founder} href={resolve(`league/${founder.id}/`)} label={`Meet ${founder.names}`} />
				<strong class="text-md">{founder.short}</strong>
				<span class="text-sm">{founder.startup ?? founder.country}</span>
			</li>
		{/each}
		{#each { length: SHORTS - of.length } as _, i (i)}
			<li>
				<a class="free radius ringed" href={`${resolve('/')}?v=nominate`}>
					<strong class="text-xl">Your startup here?</strong>
					<span class="text-md">Nominate it</span>
				</a>
			</li>
		{/each}
	</ul>
</section>

<style>
	.shorts {
		width: min(64rem, 100%);
		box-sizing: border-box;
		margin: 0 auto;
		padding: var(--space-6) clamp(var(--space-5), 4vw, 2.5rem);
	}
	.shorts:not(.glass) {
		width: 100%;
		padding: 0;
	}
	h2 {
		margin: 0 0 var(--space-6);
		text-align: center;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-6);
	}
	li {
		display: grid;
		align-content: start;
		text-align: center;
	}
	li strong {
		margin-top: var(--space-4);
	}
	.free {
		display: grid;
		align-content: center;
		gap: var(--space-2);
		box-sizing: border-box;
		aspect-ratio: 9 / 16;
		padding: var(--space-3);
		background: color-mix(in srgb, var(--paper) 45%, transparent);
		text-decoration: none;
	}
	.free:hover {
		background: color-mix(in srgb, var(--paper) 75%, transparent);
	}
	.free strong {
		margin: 0;
		font-family: var(--heading);
	}
	@media (max-width: 700px) {
		ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
