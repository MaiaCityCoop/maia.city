<script lang="ts">
	// The Solarpunk League's own front page: what it is about, who leads this month, and the way in.
	import { resolve } from '$app/paths';
	import Button from '../brand/Button.svelte';
	import Board from './Board.svelte';
	import Header from './Header.svelte';
	import { PICTURES } from './league';
	import Nominate from './Nominate.svelte';
	import Stage from './Stage.svelte';
</script>

<Header />
<main>
	<Stage picture={PICTURES.city} first>
		<div class="welcome glass">
			<h1 class="text-display">Tomorrow is being built today</h1>
			<p class="text-lg">
				Solarpunk is the future we would love to wake up in: clean power, food forests, cities full
				of life. It sounds like a dream. Real founders are laying its first stones right now.
			</p>
			<p class="text-lg">Every month Maia nominates them, and you decide who leads.</p>
			<div class="ways">
				<Button variant="primary" href={`${resolve('league/')}#board`}>See who leads</Button>
				<Button href={`${resolve('league/')}#nominate`}>Nominate a startup</Button>
			</div>
		</div>
	</Stage>
	<Stage picture={PICTURES.hall} id="board"><Board /></Stage>
	<Stage picture={PICTURES.garden} id="nominate"><Nominate /></Stage>
</main>

<style>
	.welcome {
		width: min(42rem, 100%);
		box-sizing: border-box;
		padding: clamp(var(--space-5), 4vw, 2.5rem);
	}
	h1,
	p {
		margin: 0 0 var(--space-4);
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
