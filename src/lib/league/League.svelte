<script lang="ts">
	// The front page of Maia City: the Solarpunk League, who leads this month, and the way in.
	import { resolve } from '$app/paths';
	import Button from '../brand/Button.svelte';
	import LegalLinks from '../LegalLinks.svelte';
	import Board from './Board.svelte';
	import Header from './Header.svelte';
	import { FOUNDERS, PICTURES, shorts } from './league';
	import { OPEN } from './open';
	import Shorts from './Shorts.svelte';
	import Stage from './Stage.svelte';

	const nominate = `${resolve('/')}?v=nominate`;
</script>

<svelte:head>
	<title>Solarpunk League · Maia City</title>
	<meta name="description" content="The founders who build tomorrow today." />
</svelte:head>

<Header />
<Stage picture={PICTURES.city} first>
	<div class="welcome glass">
		<h1 class="title">Solarpunk League</h1>
		<p class="text-2xl">Tomorrow is being built today.</p>
		<p class="text-lg">
			Clean power, food forests, cities full of life: it sounds like a dream. Real founders are
			laying its first stones right now. Every month Maia nominates them, and
			{OPEN ? 'you decide who leads' : 'soon you decide who leads'}.
		</p>
		<div class="ways">
			<Button variant="primary" href={nominate}>Nominate a startup</Button>
			<Button href={`${resolve('league/')}#board`}
				>{OPEN ? 'See who leads' : 'Meet the nominees'}</Button
			>
		</div>
	</div>
</Stage>
<Stage picture={PICTURES.hall} id="board"><Board /></Stage>
<Stage picture={PICTURES.city}>
	<Shorts title={OPEN ? 'Watch their stories' : 'Their stories'} of={shorts(FOUNDERS)} />
</Stage>
<Stage picture={PICTURES.garden} id="nominate" face>
	<div class="welcome beside glass">
		<h2 class="text-display">Who builds your tomorrow?</h2>
		<p class="text-lg">
			Your own startup, or one you love. Each month Maia turns nominees into a short film.
		</p>
		<div class="ways"><Button variant="primary" href={nominate}>Nominate a startup</Button></div>
	</div>
</Stage>
<LegalLinks />

<style>
	.welcome {
		width: min(42rem, 100%);
		box-sizing: border-box;
		padding: clamp(var(--space-5), 4vw, 2.5rem);
	}
	/* Beside Maia, not before their face. */
	.beside {
		width: min(34rem, 100%);
	}
	.title {
		font-size: var(--text-hero);
		line-height: 0.95;
	}
	h1,
	h2,
	p {
		margin: 0 0 var(--space-4);
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
