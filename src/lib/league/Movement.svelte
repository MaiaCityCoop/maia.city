<script lang="ts">
	// What solarpunk is and why the League follows it, set like the first story of a magazine; then
	// the people it is about.
	import { FOUNDERS, shorts } from './league';
	import { OPEN } from './open';
	import Shorts from './Shorts.svelte';
	import Spread from './Spread.svelte';
</script>

<Spread tone="light" topic="The movement">
	<h2>It began as a picture. Now it has an address.</h2>
	<div class="story">
		<p class="first">
			Solarpunk began as a picture: cities grown through with trees, light that comes from the sun,
			streets full of neighbours. A future you would want to wake up in.
		</p>
		<p>
			Then some people stopped waiting for it. In Finland a tower of hot sand warms a town. Others
			grow food out of thin air. A chemist who fetched water as a child in Amman now draws it from
			the desert sky.
		</p>
		<p>
			Each of them makes the news for a day. Together they are a movement, and it grows all over the
			world. The League follows it: who is building, what already works, and who deserves to be
			seen.
		</p>
	</div>
	<Shorts
		plain
		title={OPEN ? 'Watch their stories' : 'Meet the first four'}
		of={shorts(FOUNDERS)}
	/>
</Spread>

<style>
	h2 {
		margin: 0;
		max-width: 14ch;
		font-size: var(--text-hero);
		line-height: 0.95;
	}
	.story {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		margin: clamp(2.5rem, 6vw, 5rem) 0 clamp(4rem, 8vw, 7rem);
	}
	p {
		margin: 0;
		padding: 0 var(--space-6);
		font-size: var(--text-xl);
		line-height: 1.5;
		text-wrap: pretty;
	}
	/* The rule between two columns is a line of light. */
	p + p {
		background: linear-gradient(var(--light), var(--warm)) 0 0 / 2px 100% no-repeat;
	}
	p:first-child {
		padding-left: 0;
	}
	p:last-child {
		padding-right: 0;
	}
	.first::first-letter {
		float: left;
		margin: 0.06em 0.09em 0 0;
		font: 700 4.6em / 0.74 var(--heading);
		color: var(--light-ink);
	}
	@media (max-width: 900px) {
		.story {
			grid-template-columns: 1fr;
			gap: var(--space-6);
		}
		p,
		p:last-child {
			padding: 0;
		}
		p + p,
		p + p:last-child {
			padding-top: var(--space-6);
			background: linear-gradient(90deg, var(--light), var(--warm)) 0 0 / 5rem 2px no-repeat;
		}
	}
</style>
