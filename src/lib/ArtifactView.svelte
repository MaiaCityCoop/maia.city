<script lang="ts">
	import Card from './brand/Card.svelte';
	import Button from './brand/Button.svelte';
	// One artifact, blob or link, with a preview in place and who made it.
	import { action, op } from './data.svelte';
	import { ago } from './format';
	import { onMount } from 'svelte';
	import { blobUrl as urlOf, openBlob } from './blobs';
	import BlobImage from './BlobImage.svelte';
	import Icon from './Icon.svelte';
	import Markdown from './Markdown.svelte';
	import ArtifactAbout from './ArtifactAbout.svelte';
	import AsideMeta from './shell/AsideMeta.svelte';
	import { useShell } from './shell/slots.svelte';
	import ArtifactAuthors, { type Author } from './ArtifactAuthors.svelte';
	import {
		artifactGroup,
		artifactHref,
		artifactSource,
		subtypeLabel,
		type LibraryArtifact
	} from './artifacts';

	let {
		id,
		onClose,
		onIdentity = () => {}
	}: {
		id: string;
		onClose: () => void;
		/** I-189: open an author's identity. */
		onIdentity?: (id: string) => void;
	} = $props();

	type Full = LibraryArtifact & {
		/** I-189: who made it, in order: each account it came from and the identity behind it. */
		authors: Author[];
	};
	let r = $state<Full | null>(null);

	/** What the preview shows: a signed URL for PDFs, text for text blobs (images: BlobImage). */
	let blobUrl = $state<string | null>(null);
	let text = $state<string | null>(null);

	const group = $derived(r ? artifactGroup(r) : null);
	const type = $derived(r?.blob_type ?? '');
	const isImage = $derived(type.startsWith('image/'));
	const isPdf = $derived(type === 'application/pdf');
	const isMarkdown = $derived(/markdown/.test(type) || /\.md$/i.test(r?.title ?? ''));
	const href = $derived(r ? artifactHref(r) : null);
	const site = $derived.by(() => {
		try {
			return r?.url ? new URL(r.url).hostname.replace(/^www\./, '') : '';
		} catch {
			return '';
		}
	});

	const open = () => openBlob(r!.blob_hash!);

	const load = action(async () => {
		r = await op<Full>('artifact.get', { id });
		if (r.blob_hash) {
			if (r.blob_type === 'application/pdf') blobUrl = await urlOf(r.blob_hash);
			else if (!r.blob_type?.startsWith('image/'))
				text = await op<{ text: string }>('blob.text', { hash: r.blob_hash })
					.then((t) => t.text)
					// a text that cannot be read shows the artifact without it
					.catch(() => null);
		}
	});
	onMount(() => {
		void load.run();
	});
	// I-196: the artifact's title is the top bar; its facts and its authors the right aside.
	useShell(() => ({
		title: r?.title ?? 'Artifact',
		back: { to: 'artifacts', onclick: onClose },
		right: r ? details : undefined
	}));
</script>

{#if load.error}
	<p class="error" role="alert">{load.error}</p>
{/if}

{#if r}
	<div class="cards">
		<Card
			><div class="head">
				<div>
					<p class="source text-sm">{artifactSource(r)}</p>
					{#if r.note}
						<p class="note">{r.note}</p>
					{/if}
				</div>
				{#if href}
					<Button variant="primary" {href} target="_blank" rel="noopener noreferrer">
						Open <Icon name="arrow" size={16} />
					</Button>
				{:else if r.blob_hash}
					<Button variant="primary" onclick={open}>
						Download <Icon name="arrow" size={16} />
					</Button>
				{/if}
			</div></Card
		>

		<Card
			><div class="preview">
				<h3 class="eyebrow">Preview</h3>
				{#if isImage && r.blob_hash}
					<!-- I-284: the image itself, fitted to the screen; a picture that cannot load says so. -->
					<BlobImage hash={r.blob_hash} class="radius-sm" alt={r.title} fallback={noImage} />
				{:else if load.busy}
					<p class="empty flush" role="status">Loading preview…</p>
				{:else if isPdf && blobUrl}
					<iframe class="radius-sm" src={blobUrl} title={r.title}></iframe>
				{:else if text != null}
					{#if isMarkdown}
						<Markdown {text} />
					{:else}
						<pre class="text-sm radius-sm">{text}</pre>
					{/if}
				{:else if r.thumbnail_hash}
					<BlobImage
						hash={r.thumbnail_hash}
						class="radius-sm"
						url={r.thumbnail_url}
						alt={r.title}
					/>
				{:else if group === 'link' && r.url}
					<div class="linkcard radius-sm">
						<span class="site text-xl">{site}</span>
						<span class="url text-sm">{r.url}</span>
						<span class="hint text-xs">Links open on their own site.</span>
					</div>
				{:else}
					<p class="empty flush">No preview for {type || 'this file'}.</p>
				{/if}
			</div></Card
		>
		<ArtifactAbout {r} />
	</div>
{:else if !load.error}
	<p class="empty flush" role="status">Loading artifact…</p>
{/if}

{#snippet noImage()}
	<p class="empty flush">The image is loading or could not be shown.</p>
{/snippet}

{#snippet details()}
	{#if r}
		<div class="facts">
			<AsideMeta
				heading="Artifact"
				rows={[
					{ label: 'Kind', value: r.kind },
					{ label: 'Source', value: r.subtype ? subtypeLabel(r.subtype) : '' },
					{ label: 'Added', value: `${ago(r.created_at)} ago` },
					{ label: 'Type', value: r.blob_type ?? '' },
					{ label: 'BLAKE3', value: r.blob_hash ?? '' },
					{ label: 'Address', value: r.url ?? '' }
				]}
			/>

			<ArtifactAuthors authors={r.authors ?? []} {onIdentity} />
		</div>
	{/if}
{/snippet}

<style>
	.cards {
		display: grid;
		gap: var(--card-gap);
	}
	/* Also the cards ArtifactAbout renders. */
	.cards :global(h3) {
		margin: 0 0 0.6rem;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-5);
	}
	.source {
		margin: 0;
		color: var(--ink-2);
		overflow-wrap: anywhere;
	}
	.note {
		margin: 0.5rem 0 0;
		max-width: 46rem;
	}
	.preview :global(img) {
		display: block;
		max-width: 100%;
		height: auto;
		max-height: 70vh;
		object-fit: contain;
		margin: 0 auto;
	}
	.preview iframe {
		width: 100%;
		height: 70vh;
		border: none;
		background: var(--paper);
	}
	pre {
		margin: 0;
		max-height: 70vh;
		overflow: auto;
		padding: 0.8rem;
		background: var(--sand);
		white-space: pre-wrap;
	}
	.linkcard {
		display: grid;
		gap: 0.35rem;
		padding: 1.4rem;
		background: var(--sand);
	}
	.site {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-family: var(--heading);
		color: var(--ink);
	}
	.url {
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	/* The author list of the right aside (ArtifactAuthors). */
	.facts :global(ul) {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.facts :global(.ref) {
		padding: 0.35rem 0;
		overflow-wrap: anywhere;
	}
	.facts :global(.in) {
		color: var(--ink-2);
		margin-left: 0.35rem;
	}
	@media (max-width: 900px) {
		.head {
			flex-direction: column;
			align-items: flex-start;
		}
	}
</style>
