<script lang="ts">
	import Card from './brand/Card.svelte';
	// I-169, I-174: what artifact.ingest wrote for a link: its description (three sentences at most)
	// and its summary (an overview, then the key points), and the original it was read from (a
	// transcript or the page's text), loaded from its blob.
	import { op, query } from './data.svelte';
	import Markdown from './Markdown.svelte';
	import type { LibraryArtifact } from './artifacts';

	let { r }: { r: LibraryArtifact } = $props();

	const source = query(async () =>
		r.source_hash ? (await op<{ text: string }>('blob.text', { hash: r.source_hash })).text : null
	);
	const original = $derived(source.value);
	const loading = $derived(!!r.source_hash && source.loading);
	const failed = $derived(source.error);
</script>

{#if r.description || r.summary}
	<Card>
		{#if r.description}
			<h3 class="eyebrow">Description</h3>
			<p class="text-lg">{r.description}</p>
		{/if}
		{#if r.summary}
			<h3 class="eyebrow">Summary</h3>
			<Markdown text={r.summary} />
		{/if}
	</Card>
{/if}
{#if original != null}
	<Card>
		<details>
			<summary class="eyebrow">{r.kind === 'video' ? 'Transcript' : 'Original text'}</summary>
			<Markdown text={original} />
		</details>
	</Card>
{:else if loading}
	<Card aria-busy="true">
		<p class="empty flush">Loading the original.</p>
	</Card>
{:else if failed}
	<Card>
		<p class="empty flush" role="alert">The original could not be loaded: {failed}</p>
	</Card>
{:else if r.status === 'partial'}
	<Card>
		<p class="empty flush">
			{r.kind === 'video'
				? 'No transcript: the video has no captions we could read.'
				: 'The original text could not be read.'}
		</p>
	</Card>
{/if}

<style>
	summary {
		cursor: pointer;
	}
	.text-lg {
		margin: 0 0 var(--space-4);
	}
</style>
