<script lang="ts">
	import Card from './brand/Card.svelte';
	import Button from './brand/Button.svelte';
	import { op, query } from './data.svelte';
	// I-136: the citizens' game screen, a mock for now. game.hello decides on the server who may
	// see it; anyone else gets the way to become a citizen (I-135), which is the journey (I-159;
	// onMembership leads there). A paid checkout returns here.

	let { onMembership }: { onMembership: () => void } = $props();

	const access = query(() =>
		op<{ hello: string; name: string }>('game.hello').catch((e) => {
			if (e?.code === 'not_citizen') return null;
			throw e;
		})
	);
	const hello = $derived(access.value);
</script>

<div class="narrow">
	<Card aria-label="Game"
		><div class="centered">
			{#if hello}
				<h2 class="text-2xl">{hello.hello}</h2>
				<p class="hint">Welcome, {hello.name}. The game starts here.</p>
			{:else if hello === null}
				<h2 class="text-2xl">For citizens</h2>
				<p class="hint">
					The game is open to citizens. If you have just paid, it can take a moment to arrive.
				</p>
				<Button variant="primary" onclick={onMembership}>Become a citizen</Button>
			{:else if access.error}
				<p class="error" role="alert">{access.error}</p>
			{:else}
				<p role="status">Loading…</p>
			{/if}
		</div></Card
	>
</div>

<style>
	h2 {
		margin: 0.4rem 0 0.8rem;
		overflow-wrap: anywhere;
	}
</style>
