<script lang="ts">
	// I-169, I-174: what artifact.ingest wrote for a link: its description (three sentences at most)
	// and its summary (an overview, then the key points), and the original it was read from (a
	// transcript or the page's text), loaded from its blob.
	import { op, query } from './data.svelte';
	import Markdown from './Markdown.svelte';
	import type { LibraryArtifact } from './intents.svelte';

	let { r }: { r: LibraryArtifact } = $props();

	const source = query(async () =>
		r.source_hash ? (await op<{ text: string }>('blob.text', { hash: r.source_hash })).text : null
	);
	const original = $derived(source.value);
	const loading = $derived(!!r.source_hash && source.loading);
	const failed = $derived(source.error);
</script>

{#if r.description || r.summary}
	<section class="card about">
		{#if r.description}
			<h3 class="eyebrow">Description</h3>
			<p class="lede text-lead">{r.description}</p>
		{/if}
		{#if r.summary}
			<h3 class="eyebrow">Summary</h3>
			<Markdown text={r.summary} />
		{/if}
	</section>
{/if}
{#if original != null}
	<section class="card">
		<details>
			<summary class="eyebrow">{r.kind === 'video' ? 'Transcript' : 'Original text'}</summary>
			<Markdown text={original} />
		</details>
	</section>
{:else if loading}
	<section class="card" aria-busy="true">
		<p class="empty flush">Loading the original.</p>
	</section>
{:else if failed}
	<section class="card">
		<p class="empty flush" role="alert">The original could not be loaded: {failed}</p>
	</section>
{:else if r.status === 'partial'}
	<section class="card">
		<p class="empty flush">
			{r.kind === 'video'
				? 'No transcript: the video has no captions we could read.'
				: 'The original text could not be read.'}
		</p>
	</section>
{/if}

<style>
	.about :global(p) {
		margin: 0 0 0.6rem;
	}
	summary {
		cursor: pointer;
	}
</style>
