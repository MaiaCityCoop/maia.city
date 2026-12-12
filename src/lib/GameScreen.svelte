<script lang="ts">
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

<section class="game card welcome" aria-label="Game">
	{#if hello}
		<h2>{hello.hello}</h2>
		<p class="line">Welcome, {hello.name}. The game starts here.</p>
	{:else if hello === null}
		<h2>For citizens</h2>
		<p class="line">
			The game is open to citizens. If you have just paid, it can take a moment to arrive.
		</p>
		<button type="button" class="primary" onclick={onMembership}>Become a citizen</button>
	{:else if access.error}
		<p class="error" role="alert">{access.error}</p>
	{:else}
		<p role="status">Loading…</p>
	{/if}
</section>

<style>
	.game {
		background:
			radial-gradient(
				120% 80% at 100% 0%,
				color-mix(in srgb, var(--ember) 16%, transparent),
				transparent 60%
			),
			var(--card);
	}
	h2 {
		margin: 0.4rem 0 0.8rem;
		font-size: var(--text-screen);
		line-height: 1.05;
		overflow-wrap: anywhere;
	}
	.line {
		color: var(--muted);
	}
</style>
