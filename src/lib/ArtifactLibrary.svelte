<script lang="ts">
	// Every artifact, stored blob or link, as the same card. Read-only; filter by chips.
	import { op, query } from './data.svelte';
	import { ago } from './format';
	import BlobImage from './BlobImage.svelte';
	import Icon, { type IconName } from './Icon.svelte';
	import {
		artifactGroup,
		artifactSource,
		subtypeLabel,
		type LibraryArtifact,
		type ArtifactGroup
	} from './intents.svelte';
	import AsideNav from './shell/AsideNav.svelte';
	import { useShell } from './shell/slots.svelte';

	// I-192: every artifact is a file we store or a link elsewhere; intents and PRs are not here.
	let { onOpen }: { onOpen: (id: string) => void } = $props();

	const lib = query(() => op<LibraryArtifact[]>('artifact.library'));
	const all = $derived(lib.value ?? []);
	let group = $state<ArtifactGroup | 'all'>('all');
	/** I-169: the source a link was read from (YouTube, Web), or every source. */
	let subtype = $state<string | null>(null);

	const GROUPS: { key: ArtifactGroup | 'all'; label: string }[] = [
		{ key: 'all', label: 'All' },
		{ key: 'file', label: 'Files' },
		{ key: 'link', label: 'Links' }
	];
	const KIND_ICON: Record<string, IconName> = {
		file: 'file',
		article: 'link',
		paper: 'note',
		doc: 'note',
		video: 'arrow',
		image: 'file'
	};
	const count = (g: ArtifactGroup | 'all') =>
		g === 'all' ? all.length : all.filter((r) => artifactGroup(r) === g).length;
	const subtypes = $derived([
		...new Set(all.map((r) => r.subtype).filter((s): s is string => !!s))
	]);
	const shown = $derived(
		all.filter(
			(r) => (group === 'all' || artifactGroup(r) === group) && (!subtype || r.subtype === subtype)
		)
	);

	// I-196: what to show is the left aside: by kind, then by source.
	useShell(() => ({ left: filters }));
</script>

{#if lib.error}
	<p class="error" role="alert">{lib.error}</p>
{/if}

<div class="grid" aria-busy={lib.loading}>
	{#each shown as r (r.id)}
		<button type="button" class="card" data-group={artifactGroup(r)} onclick={() => onOpen(r.id)}>
			<!-- I-284: an image or a link with a picture shows its thumbnail; else the file tile. -->
			{#if r.thumbnail_hash}
				<BlobImage
					class="tile thumb"
					hash={r.thumbnail_hash}
					url={r.thumbnail_url}
					alt=""
					loading="lazy"
					fallback={tile}
				/>
			{:else}
				{@render tile()}
			{/if}
			{#snippet tile()}
				<span class="tile">
					<Icon name={r.blob_hash ? 'file' : (KIND_ICON[r.kind] ?? 'link')} size={20} />
					<span class="type">{r.blob_type ?? r.kind}</span>
				</span>
			{/snippet}
			<span class="body">
				<span class="eyebrow">
					{r.kind}{#if r.subtype}
						· {subtypeLabel(r.subtype)}
					{/if}
					· {ago(r.created_at)}
				</span>
				<span class="title text-item">{r.title}</span>
				<span class="source">{artifactSource(r)}</span>
				{#if r.description || r.note}
					<span class="note">{r.description || r.note}</span>
				{/if}
				{#if r.status === 'partial'}
					<span class="partial">No transcript or text</span>
				{/if}
			</span>
			<span class="refs radius-pill text-tiny" title="referenced by">{r.refs}</span>
		</button>
	{:else}
		{#if !lib.loading}
			<p class="empty">No artifacts yet.</p>
		{/if}
	{/each}
</div>

{#snippet filters()}
	<AsideNav
		heading="Kind"
		items={GROUPS.map((g) => ({
			key: g.key,
			label: g.label,
			count: count(g.key),
			on: group === g.key,
			pick: () => (group = g.key)
		}))}
	/>
	{#if subtypes.length}
		<AsideNav
			heading="Source"
			items={subtypes.map((st) => ({
				key: st,
				label: subtypeLabel(st),
				count: all.filter((r) => r.subtype === st).length,
				on: subtype === st,
				pick: () => (subtype = subtype === st ? null : st)
			}))}
		/>
	{/if}
{/snippet}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		gap: 0.6rem;
	}
	.card {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		display: grid;
		grid-template-columns: 3.4rem minmax(0, 1fr) auto;
		gap: 0.8rem;
		align-items: start;
		padding: 0.75rem;
		border-radius: var(--radius-sm);
		background: var(--card);
		box-shadow: var(--shadow);
		transition: transform 0.15s ease;
	}
	.card:hover {
		transform: translateY(-1px);
	}
	.card:focus-visible {
		outline: 2px solid var(--amber);
	}
	.grid :global(.tile) {
		height: 3.4rem;
		border-radius: 10px;
		display: grid;
		place-items: center;
		align-content: center;
		gap: 0.15rem;
		background: var(--card-2);
		border: 1px solid var(--line);
		color: var(--ink);
	}
	.grid :global(.thumb) {
		width: 3.4rem;
		object-fit: cover;
		padding: 0;
	}
	.partial {
		font-size: 0.66rem;
		color: var(--muted);
	}
	.card[data-group='file'] .tile {
		background: var(--navy);
		border-color: var(--navy);
		color: var(--amber);
	}
	.type {
		max-width: 3rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.5rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		opacity: 0.8;
	}
	.body {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
	}
	.body .eyebrow {
		font-size: 0.6rem;
	}
	.title {
		color: var(--ink);
		font-weight: 500;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	.source {
		font-size: 0.74rem;
		color: var(--muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.note {
		font-size: 0.76rem;
		color: var(--text);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.refs {
		min-width: 1.4rem;
		padding: 0.1rem 0.4rem;
		background: var(--bg);
		text-align: center;
		color: var(--muted);
	}
</style>
