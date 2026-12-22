<script lang="ts">
	// The front page, signed out: a welcome, the one way in, and the legal links.
	import { resolve } from '$app/paths';
	import Button from './brand/Button.svelte';
	import Ring from './brand/Ring.svelte';
	import Logo from './Logo.svelte';

	let { onEnter }: { onEnter: () => void } = $props();
</script>

<svelte:head>
	<meta name="description" content="Welcome to Maia City." />
</svelte:head>

<main class="landing">
	<div class="welcome">
		<span class="mark"><Logo size="clamp(7rem, 22vw, 10rem)" large /><Ring gap={10} /></span>
		<h1 class="text-display">Welcome to Maia City</h1>
		<Button variant="primary" onclick={onEnter}>Sign up or sign in</Button>
	</div>
	<nav class="legal text-sm" aria-label="Legal">
		<a href={resolve('site-notice/')}>Site notice</a>
		<a href={resolve('privacy-policy/')}>Privacy</a>
	</nav>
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
		position: relative;
	}
	h1 {
		margin: 0;
	}
	.legal {
		display: flex;
		justify-content: center;
		gap: var(--space-5);
		color: var(--ink-2);
	}
</style>
