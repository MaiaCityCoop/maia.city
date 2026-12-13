<script lang="ts">
	import { markdown } from './markdown';

	let { text }: { text: string } = $props();
	const html = $derived(markdown(text));
</script>

<div class="md">{@html html}</div>

<style>
	.md {
		line-height: 1.55;
		font-size: var(--text-prose);
		color: var(--text);
	}
	.md :global(h1),
	.md :global(h2) {
		font-size: var(--text-heading);
		margin: 1rem 0 0.35rem;
	}
	.md :global(h3) {
		font-size: var(--text-subheading);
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
		font-size: var(--text-inline-code);
		background: var(--bg);
		padding: 0.1rem 0.35rem;
		border-radius: var(--radius-code);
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
		border-bottom: 1px solid var(--line);
		vertical-align: top;
	}
	.md :global(th) {
		font-weight: 500;
	}
</style>
