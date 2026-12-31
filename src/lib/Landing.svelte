<script lang="ts">
	// The front page, signed out: a welcome, the one way in, and the legal links.
	import Button from './brand/Button.svelte';
	import LegalLinks from './LegalLinks.svelte';
	import Logo from './Logo.svelte';

	let { onEnter }: { onEnter: () => void } = $props();
</script>

<svelte:head>
	<meta name="description" content="Welcome to Maia City." />
</svelte:head>

<main class="landing">
	<div class="welcome">
		<span class="mark ringed"><Logo size="clamp(7rem, 22vw, 10rem)" large /></span>
		<h1 class="text-display">Welcome to Maia City</h1>
		<Button variant="primary" onclick={onEnter}>Sign up or sign in</Button>
	</div>
	<LegalLinks />
</main>

<style>
	.landing {
		display: flex;
		flex-direction: column;
		padding: var(--space-5);
		text-align: center;
	}
	.welcome {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-6);
	}
	.mark {
		border-radius: var(--radius-pill);
		--round: var(--radius-pill);
	}
	h1 {
		margin: 0;
	}
</style>
