<script lang="ts">
	// How the list comes about: whoever names somebody, what Maia checks, and who ranks.
	import { OPEN } from './open';
	import Spread from './Spread.svelte';

	const steps = [
		[
			'You name them',
			'Anyone can nominate: your own startup, your neighbour’s, or somebody you admire from afar.'
		],
		[
			'Maia checks',
			'Who they are, what already works, and where it can be read. Every portrait names its sources.'
		],
		[
			'The community ranks',
			OPEN
				? 'A like on any platform is a vote. No place is for sale.'
				: 'Voting opens soon. One thing is settled already: no place is for sale.'
		]
	];
</script>

<Spread tone="dark" topic="Found and ranked by the community">
	<div class="top">
		<h2>The news counts what breaks. <em>We count what gets built.</em></h2>
		<p class="many">
			<strong>1,000+</strong>
			<span class="text-lg">
				founders from more than 200 countries and territories are on our list so far.
			</span>
		</p>
	</div>
	<ol class="list">
		{#each steps as [name, text], i (name)}
			<li class="beam">
				<span class="number text-display">{i + 1}</span>
				<h3 class="text-2xl">{name}</h3>
				<p class="text-lg">{text}</p>
			</li>
		{/each}
	</ol>
</Spread>

<style>
	.top {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		align-items: end;
		gap: var(--space-6);
	}
	h2 {
		margin: 0;
		font-size: var(--text-display);
		line-height: 1;
	}
	em {
		display: block;
		font-style: normal;
		color: var(--warm);
	}
	.many {
		display: grid;
		gap: var(--space-2);
		margin: 0;
	}
	.many strong {
		font: 700 var(--text-hero) / 0.9 var(--heading);
		letter-spacing: var(--tracking-tight);
		color: var(--light);
	}
	ol {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-6);
		margin-top: clamp(3rem, 7vw, 6rem);
	}
	li {
		padding-top: var(--space-5);
	}
	.number {
		font-family: var(--heading);
		font-weight: 700;
		line-height: 1;
		color: var(--light);
	}
	h3 {
		margin: var(--space-4) 0 var(--space-2);
	}
	li p {
		margin: 0;
		color: var(--pale);
	}
	@media (max-width: 900px) {
		.top,
		ol {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
