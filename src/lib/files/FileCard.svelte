<script lang="ts">
	// One stored file in the list: what it looks like, or its sound to play at once, its tags, and
	// where it is used. Its name opens it.
	import BlobImage from '../BlobImage.svelte';
	import Card from '../brand/Card.svelte';
	import { ago, bytes, short } from '../format';
	import Icon from '../Icon.svelte';
	import { formatOf, iconOf, type StoredFile } from './files';

	let { file, onOpen }: { file: StoredFile; onOpen: () => void } = $props();
	const name = $derived(file.name ?? `${formatOf(file.content_type)} ${short(file.hash, 8)}`);
</script>

{#snippet sign()}
	<Icon name={iconOf(file.type)} size={30} />
	<span class="text-xs">{formatOf(file.content_type)}</span>
{/snippet}

<Card as="li" class="file">
	<button
		type="button"
		class="face radius-sm"
		class:low={file.type === 'audio'}
		onclick={onOpen}
		aria-label={`Open ${name}`}
	>
		{#if file.type === 'image' && file.url}
			<BlobImage hash={file.hash} url={file.url} alt="" loading="lazy" fallback={sign} />
		{:else if file.type === 'video' && file.url}
			<video src={`${file.url}#t=1`} preload="metadata" muted playsinline></video>
			<span class="play"><Icon name="play" size={22} /></span>
		{:else}
			{@render sign()}
		{/if}
	</button>
	{#if file.type === 'audio' && file.url}
		<audio controls preload="none" src={file.url} aria-label={name}>
			<track kind="captions" label="No captions are stored" />
		</audio>
	{/if}
	<button type="button" class="name text-md" onclick={onOpen}>{name}</button>
	<p class="text-xs">
		{formatOf(file.content_type)}, {bytes(file.size)}, {ago(file.created_at)} ago
	</p>
	{#if file.films.length}
		<p class="text-xs">In {file.films.join(', ')}</p>
	{/if}
	<ul class="list">
		{#each file.tags as tag (tag)}
			<li class="chip">{tag}</li>
		{/each}
	</ul>
</Card>

<style>
	:global(.file) {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		padding: var(--space-4);
	}
	.face {
		position: relative;
		display: grid;
		place-items: center;
		align-content: center;
		gap: var(--space-1);
		width: 100%;
		aspect-ratio: 16 / 10;
		overflow: clip;
		background: var(--sand);
		color: var(--ink-2);
	}
	.low {
		aspect-ratio: 16 / 5;
	}
	.face :global(img),
	video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.face :global(img) {
		object-fit: contain;
	}
	.play {
		position: absolute;
		display: grid;
		place-items: center;
		width: 3rem;
		aspect-ratio: 1;
		border-radius: var(--radius-pill);
		background: var(--sun);
		color: var(--ink);
	}
	audio {
		width: 100%;
		height: 2.5rem;
	}
	.name {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-weight: 600;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	.name:hover {
		text-decoration: underline;
	}
	p {
		margin: 0;
		color: var(--ink-2);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
</style>
