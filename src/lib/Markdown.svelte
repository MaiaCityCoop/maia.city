<script lang="ts">
	import { markdown } from './markdown';

	let { text }: { text: string } = $props();
	const html = $derived(markdown(text));
</script>

<div class="md">{@html html}</div>

<style>
	.md {
		line-height: 1.55;
		font-size: var(--text-md);
		color: var(--ink);
	}
	.md :global(h1),
	.md :global(h2) {
		font-size: var(--text-xl);
		margin: 1rem 0 0.35rem;
	}
	.md :global(h3) {
		font-size: var(--text-md);
		margin: 0.9rem 0 0.3rem;
	}
	.md :global(:first-child) {
		margin-top: 0;
	}
	.md :global(p),
	.md :global(ul),
	.md :global(ol) {
		margin: 0 0 0.6rem;
	}
	/* I-118: a code block scrolls inside its own box instead of widening the card. */
	.md :global(pre) {
		max-width: 100%;
		overflow-x: auto;
		overflow-wrap: normal;
	}
	.md :global(code) {
		font-size: var(--text-code);
		background: var(--ground);
		padding: 0.1rem 0.35rem;
		border-radius: var(--radius-xs);
	}
	.md :global(table) {
		border-collapse: collapse;
		width: 100%;
		margin: 0.6rem 0 1rem;
	}
	.md :global(th),
	.md :global(td) {
		text-align: left;
		padding: 0.35rem 0.5rem;
		background: var(--dots);
		vertical-align: top;
	}
	.md :global(th) {
		font-weight: 600;
	}
</style>
