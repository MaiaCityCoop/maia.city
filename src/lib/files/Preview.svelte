<script lang="ts">
	// A stored file as it is: seen, played, heard or read in place. What a program is made of is read
	// from the program itself.
	import { op, query } from '../data.svelte';
	import BlobImage from '../BlobImage.svelte';
	import { blobLink } from '../blobs';
	import { bytes, plural } from '../format';
	import Markdown from '../Markdown.svelte';

	let {
		hash,
		type,
		name,
		size = 0
	}: { hash: string; type: string; name: string; size?: number } = $props();

	/** A video or sound asks for its bytes all the while it plays. */
	const HOURS = 21_600;
	const kind = $derived(
		type === 'application/pdf'
			? 'pdf'
			: type === 'application/wasm'
				? 'program'
				: (/^(image|video|audio)\//.exec(type)?.[1] ?? 'text')
	);
	const isMarkdown = $derived(/markdown/.test(type) || /\.md$/i.test(name));

	/** What a compiled program offers, without running it. */
	async function offered(url: string) {
		const program = await WebAssembly.compile(await (await fetch(url)).arrayBuffer());
		return WebAssembly.Module.exports(program).filter((e) => e.kind === 'function');
	}
	const shown = query(async () => {
		if (kind === 'image') return {};
		if (kind === 'text')
			return { read: await op<{ text: string; cut: boolean }>('blob.text', { hash }) };
		const { url } = await blobLink(hash, HOURS);
		return kind === 'program' ? { offers: await offered(url) } : { url };
	});
</script>

{#snippet none()}
	<p class="empty flush">The image is loading or could not be shown.</p>
{/snippet}

<div class="preview">
	{#if kind === 'image'}
		<BlobImage {hash} class="radius-sm" alt={name} fallback={none} />
	{:else if shown.error}
		<p class="empty flush" role="alert">
			{shown.error.includes('not_text')
				? `This file is not made to be looked at. Download it to open it (${type}).`
				: shown.error}
		</p>
	{:else if !shown.value}
		<p class="empty flush" role="status">Loading preview…</p>
	{:else if shown.value.read}
		{#if isMarkdown}
			<Markdown text={shown.value.read.text} />
		{:else}
			<pre class="text-sm radius-sm">{shown.value.read.text}</pre>
		{/if}
		{#if shown.value.read.cut}
			<p class="hint text-sm">This is its beginning. Download it to read all of it.</p>
		{/if}
	{:else if shown.value.offers}
		<p class="text-lg">
			A compiled 3D program, {bytes(size)}. The engine calls
			{plural(shown.value.offers.length, 'function')} of it:
		</p>
		<ul class="list">
			{#each shown.value.offers as f (f.name)}
				<li class="chip">{f.name}</li>
			{/each}
		</ul>
	{:else if kind === 'pdf'}
		<iframe class="radius-sm" src={shown.value.url} title={name}></iframe>
	{:else if kind === 'video'}
		<video class="radius-sm" src={shown.value.url} controls playsinline>
			<track kind="captions" label="No captions are stored" />
		</video>
	{:else}
		<audio src={shown.value.url} controls aria-label={name}>
			<track kind="captions" label="No captions are stored" />
		</audio>
	{/if}
</div>

<style>
	.preview :global(img),
	video {
		display: block;
		max-width: 100%;
		height: auto;
		max-height: 70vh;
		object-fit: contain;
		margin: 0 auto;
	}
	audio {
		display: block;
		width: 100%;
	}
	iframe {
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
		overflow-wrap: anywhere;
	}
	p {
		margin: 0 0 var(--space-3);
	}
	.hint {
		margin: var(--space-3) 0 0;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
