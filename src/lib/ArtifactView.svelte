<script lang="ts">
	// One artifact, blob or link, with a preview in place and what references it.
	import { errorText, op } from './data.svelte';
	import { ago } from './format';
	import { onMount } from 'svelte';
	import { blobUrl as urlOf, openBlob } from './blobs';
	import BlobImage from './BlobImage.svelte';
	import Icon from './Icon.svelte';
	import Markdown from './Markdown.svelte';
	import ArtifactAbout from './ArtifactAbout.svelte';
	import AsideMeta from './shell/AsideMeta.svelte';
	import AsideSection from './shell/AsideSection.svelte';
	import { useShell } from './shell/slots.svelte';
	import ArtifactAuthors, { type Author } from './ArtifactAuthors.svelte';
	import {
		artifactGroup,
		artifactHref,
		artifactSource,
		subtypeLabel,
		type LibraryArtifact
	} from './intents.svelte';

	let {
		id,
		onClose,
		onIntent,
		onIdentity = () => {}
	}: {
		id: string;
		onClose: () => void;
		onIntent: (name: string) => void;
		/** I-189: open an author's identity. */
		onIdentity?: (id: string) => void;
	} = $props();

	type Full = LibraryArtifact & {
		/** I-189: who made it, in order: each account it came from and the identity behind it. */
		authors: Author[];
		referenced_by: {
			intents: { id: string; name: string; title: string; state: string }[];
			trace: { id: string; kind: string; title: string; at: string; intent: string | null }[];
		};
	};
	let r = $state<Full | null>(null);
	let error = $state<string | null>(null);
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

	onMount(async () => {
		try {
			r = await op<Full>('artifact.get', { id });
			if (r.blob_hash) {
				if (r.blob_type === 'application/pdf') blobUrl = await urlOf(r.blob_hash);
				else if (!r.blob_type?.startsWith('image/'))
					text = await op<{ text: string }>('blob.text', { hash: r.blob_hash })
						.then((t) => t.text)
						// a text that cannot be read shows the artifact without it
						.catch(() => null);
			}
		} catch (e) {
			error = errorText(e);
		}
	});

	// I-196: the artifact's title is the top bar; its facts and who references it the right aside.
	useShell(() => ({
		title: r?.title ?? 'Artifact',
		back: { to: 'artifacts', onclick: onClose },
		right: r ? details : undefined
	}));
</script>

{#if error}
	<p class="error" role="alert">{error}</p>
{/if}

{#if r}
	<section class="head" data-group={group}>
		<div>
			<p class="source">{artifactSource(r)}</p>
			{#if r.note}
				<p class="note">{r.note}</p>
			{/if}
		</div>
		{#if href}
			<a class="open" {href} target="_blank" rel="noopener noreferrer">
				Open <Icon name="arrow" size={16} />
			</a>
		{:else if r.blob_hash}
			<button type="button" class="open" onclick={open}>
				Download <Icon name="arrow" size={16} />
			</button>
		{/if}
	</section>

	<div class="main">
		<section class="card preview">
			<h3 class="eyebrow">Preview</h3>
			{#if isImage && r.blob_hash}
				<!-- I-284: the image itself, fitted to the screen; a picture that cannot load says so. -->
				<BlobImage hash={r.blob_hash} alt={r.title} fallback={noImage} />
			{:else if isPdf && blobUrl}
				<iframe src={blobUrl} title={r.title}></iframe>
			{:else if text != null}
				{#if isMarkdown}
					<Markdown {text} />
				{:else}
					<pre>{text}</pre>
				{/if}
			{:else if r.thumbnail_hash}
				<BlobImage hash={r.thumbnail_hash} url={r.thumbnail_url} alt={r.title} />
			{:else if group === 'link' && r.url}
				<div class="linkcard">
					<span class="site">{site}</span>
					<span class="url">{r.url}</span>
					<span class="hint">Links open on their own site.</span>
				</div>
			{:else}
				<p class="empty flush">No preview for {type || 'this file'}.</p>
			{/if}
		</section>
		<ArtifactAbout {r} />
	</div>
{:else if !error}
	<p class="empty flush">Loading...</p>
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

			<AsideSection heading="Referenced by">
				<ul>
					{#each r.referenced_by.intents as i (i.id)}
						<li>
							<button type="button" class="ref" onclick={() => onIntent(i.name)}>
								<span class="tag">{i.name}</span>{i.title}
							</button>
						</li>
					{/each}
					{#each r.referenced_by.trace as t (t.id)}
						<li>
							<button
								type="button"
								class="ref"
								disabled={!t.intent}
								onclick={() => t.intent && onIntent(t.intent)}
							>
								<span class="tag">{t.kind}</span>{t.title}{#if t.intent}
									<span class="in">in {t.intent}</span>
								{/if}
							</button>
						</li>
					{/each}
					{#if !r.referenced_by.intents.length && !r.referenced_by.trace.length}
						<li class="empty flush">Nothing references it.</li>
					{/if}
				</ul>
			</AsideSection>
		</div>
	{/if}
{/snippet}

<style>
	.head {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1.5rem;
		padding: 1.3rem 1.6rem;
		margin-bottom: 0.8rem;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.source {
		margin: 0;
		font-size: 0.85rem;
		color: var(--muted);
		overflow-wrap: anywhere;
	}
	.note {
		margin: 0.5rem 0 0;
		max-width: 46rem;
	}
	.open {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.5rem 1rem;
		border-radius: 999px;
		border: none;
		background: var(--amber);
		color: var(--amber-ink);
		font-weight: 500;
		text-decoration: none;
		cursor: pointer;
	}
	/* Also the cards ArtifactAbout renders inside the grid. */
	.main :global(.card) {
		padding: 1rem 1.2rem;
		margin-bottom: 0.8rem;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.main :global(.card h3) {
		margin: 0 0 0.6rem;
	}
	.main {
		min-width: 0;
	}
	.preview :global(img) {
		display: block;
		max-width: 100%;
		height: auto;
		max-height: 70vh;
		object-fit: contain;
		margin: 0 auto;
		border-radius: var(--radius-sm);
	}
	.preview iframe {
		width: 100%;
		height: 70vh;
		border: none;
		border-radius: var(--radius-sm);
		background: #fff;
	}
	pre {
		margin: 0;
		max-height: 70vh;
		overflow: auto;
		padding: 0.8rem;
		border-radius: var(--radius-sm);
		background: var(--card-2);
		font-size: 0.8rem;
		white-space: pre-wrap;
	}
	.linkcard {
		display: grid;
		gap: 0.35rem;
		padding: 1.4rem;
		border-radius: var(--radius-sm);
		background: var(--card-2);
		border: 1px solid var(--line);
	}
	.site {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-family: var(--serif);
		font-size: 1.5rem;
		color: var(--ink);
	}
	.url {
		font-size: 0.85rem;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.hint {
		font-size: 0.75rem;
		color: var(--muted);
	}
	/* The reference lists of the right aside and of its author list (ArtifactAuthors). */
	.facts :global(ul) {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.facts :global(.ref) {
		all: unset;
		cursor: pointer;
		display: block;
		padding: 0.35rem 0;
		font-size: 0.88rem;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.facts :global(.ref:disabled) {
		cursor: default;
	}
	.facts :global(.ref:hover:not(:disabled)) {
		text-decoration: underline;
	}
	.facts :global(.tag) {
		font-size: 0.62rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--muted);
		margin-right: 0.45rem;
	}
	.facts :global(.in) {
		color: var(--muted);
		font-size: 0.78rem;
		margin-left: 0.35rem;
	}
	@media (max-width: 900px) {
		.head {
			flex-direction: column;
			align-items: flex-start;
		}
	}
</style>
