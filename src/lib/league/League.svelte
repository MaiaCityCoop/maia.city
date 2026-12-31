<script lang="ts">
	// The front page of Maia City: the Solarpunk League, who leads this month, and the way in.
	import { resolve } from '$app/paths';
	import Button from '../brand/Button.svelte';
	import Board from './Board.svelte';
	import Footer from './Footer.svelte';
	import Header from './Header.svelte';
	import FrontCover from './FrontCover.svelte';
	import { PICTURES } from './league';
	import Movement from './Movement.svelte';
	import Ranking from './Ranking.svelte';
	import Stage from './Stage.svelte';

	const nominate = `${resolve('/')}?v=nominate`;
</script>

<svelte:head>
	<title>Solarpunk League · Maia City</title>
	<meta
		name="description"
		content="Solarpunk is building the better future. Meet the founders behind it, nominated by the community."
	/>
</svelte:head>

<Header />
<Stage picture={PICTURES.city} first><FrontCover {nominate} /></Stage>
<Movement />
<Stage picture={PICTURES.hall} id="board"><Board /></Stage>
<Ranking />
<Stage picture={PICTURES.garden} id="nominate" face>
	<div class="invite glass">
		<h2 class="text-display">Who builds your tomorrow?</h2>
		<p class="text-lg">
			Somebody near you is building while others talk. Put their name on the list, or your own. Each
			month Maia turns nominees into a short film.
		</p>
		<Button variant="primary" href={nominate}> Nominate a startup </Button>
	</div>
</Stage>
<Footer />

<style>
	/* Beside Maia, not before their face. */
	.invite {
		width: min(34rem, 100%);
		box-sizing: border-box;
		padding: clamp(var(--space-5), 4vw, 2.5rem);
	}
	h2,
	p {
		margin: 0 0 var(--space-4);
	}
</style>
