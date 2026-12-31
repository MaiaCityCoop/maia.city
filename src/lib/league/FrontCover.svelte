<script lang="ts">
	// The cover: the League's name from edge to edge in the morning mist, what it stands for, and
	// the stories of this issue.
	import { resolve } from '$app/paths';
	import Button from '../brand/Button.svelte';
	import { FOUNDERS, MONTH } from './league';
	import { OPEN } from './open';

	let { nominate }: { nominate: string } = $props();
</script>

<div class="mist"></div>
<div class="cover">
	<header>
		<h1>Solarpunk League</h1>
		<p class="line beam text-md">
			<strong>The people who build tomorrow today</strong><span>{MONTH}</span>
		</p>
	</header>
	<div class="lead glass">
		<h2 class="text-display">The better future has already begun.</h2>
		<p class="text-lg">
			Solarpunk is the movement that builds it: clean power, food forests, cities full of life. The
			community
			{OPEN
				? 'finds the founders behind it, and ranks them'
				: 'names the founders behind it, and soon ranks them'}.
		</p>
		<div class="ways">
			<Button variant="primary" href={nominate}>Nominate a startup</Button>
			<Button href={`${resolve('league/')}#board`}
				>{OPEN ? 'See who leads' : 'Meet the nominees'}</Button
			>
		</div>
	</div>
	<nav class="inside glass" aria-label="In this issue">
		<p class="text-sm">In this issue</p>
		<ul class="list">
			{#each FOUNDERS as f (f.id)}
				<li>
					<a href={resolve(`league/${f.id}/`)}>
						<strong class="text-xl">{f.title}</strong>
						<span class="text-sm">{f.short}, {f.country}</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>
</div>

<style>
	.mist {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			color-mix(in srgb, var(--ground) 92%, transparent) 14%,
			color-mix(in srgb, var(--ground) 62%, transparent) 30%,
			transparent 52%
		);
	}
	.cover {
		position: relative;
		align-self: stretch;
		width: 100%;
		max-width: 96rem;
		margin: 0 auto;
		display: grid;
		grid-template: 'name name' auto '. .' 1fr 'lead inside' auto / minmax(0, 38rem) minmax(0, 21rem);
		justify-content: space-between;
		align-items: end;
		gap: var(--space-5);
	}
	header {
		grid-area: name;
	}
	h1 {
		margin: 0;
		font-size: var(--text-masthead);
		font-weight: 700;
		line-height: 0.86;
		letter-spacing: var(--tracking-masthead);
		text-align: center;
		white-space: nowrap;
	}
	.line {
		display: flex;
		justify-content: space-between;
		gap: var(--space-4);
		margin: clamp(var(--space-4), 2vw, var(--space-6)) 0 0;
		padding-top: var(--space-3);
	}
	.line span {
		white-space: nowrap;
	}
	.lead {
		grid-area: lead;
		padding: clamp(var(--space-5), 3vw, 2.5rem);
	}
	.inside {
		grid-area: inside;
		padding: var(--space-5);
	}
	.lead h2 {
		margin: 0;
		line-height: 0.98;
	}
	.lead p {
		margin: var(--space-4) 0 var(--space-5);
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
	.inside p {
		margin: 0 0 var(--space-2);
		font-weight: 600;
	}
	li {
		background: linear-gradient(90deg, var(--light), var(--warm)) 0 0 / 100% 1px no-repeat;
	}
	li a {
		display: grid;
		gap: 0.1rem;
		padding: var(--space-3) 0;
		text-decoration: none;
	}
	li strong {
		font-family: var(--heading);
		line-height: 1.1;
	}
	li a:hover strong {
		text-decoration: underline;
		text-decoration-thickness: 1px;
	}
	/* On a phone the name breaks in two, and the stories come on the next page. */
	@media (max-width: 900px) {
		.cover {
			grid-template: 'name' auto '.' 1fr 'lead' auto / minmax(0, 1fr);
		}
		h1 {
			font-size: var(--text-masthead-broken);
			text-align: left;
			white-space: normal;
		}
		.inside {
			display: none;
		}
	}
</style>
