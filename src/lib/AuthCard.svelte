<script lang="ts">
	import Card from './brand/Card.svelte';
	// I-329 (I-312): the one card of the OAuth sign-in pages (login, consent): the page's own title
	// and content (the h1 stays in the route, I-196), then the error of its action, drawn once.
	import type { Snippet } from 'svelte';

	let { error = null, children }: { error?: string | null; children: Snippet } = $props();
</script>

<main class="auth-card">
	<Card>
		{@render children()}
		{#if error}
			<p class="error" role="alert">{error}</p>
		{/if}
	</Card>
</main>

<style>
	.auth-card {
		max-width: 30rem;
		margin: 0 auto;
		padding: 4rem var(--space-5);
	}
	.auth-card :global(.card) {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-4);
	}
	.auth-card :global(:is(h1, p)) {
		margin: 0;
	}
	.auth-card :global(p:not(.error)) {
		color: var(--ink-2);
	}
	.auth-card :global(.link) {
		color: var(--ink);
		text-decoration: underline;
	}
</style>
