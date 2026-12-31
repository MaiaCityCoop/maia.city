<script lang="ts">
	import Card from './brand/Card.svelte';
	// What we keep and what we point to: every file in our storage on its shelf, and every link.
	import { op, query } from './data.svelte';
	import { ago } from './format';
	import BlobImage from './BlobImage.svelte';
	import FileGrid from './files/FileGrid.svelte';
	import { type Shelf, shelved } from './files/files';
	import { open } from './files/open.svelte';
	import Shelves from './files/Shelves.svelte';
	import Icon, { type IconName } from './Icon.svelte';
	import { artifactGroup, artifactSource, subtypeLabel, type LibraryArtifact } from './artifacts';
	import AsideNav, { type NavItem } from './shell/AsideNav.svelte';
	import { useShell } from './shell/slots.svelte';

	let { onOpen }: { onOpen: (id: string) => void } = $props();

	const lib = query(() => op<LibraryArtifact[]>('artifact.library'));
	const stored = query(() => op<Shelf[]>('blob.shelves'));
	const links = $derived((lib.value ?? []).filter((r) => artifactGroup(r) === 'link'));
	const shelves = $derived(shelved(stored.value ?? []));

	const KIND_ICON: Record<string, IconName> = {
		article: 'link',
		paper: 'note',
		doc: 'note',
		video: 'arrow',
		image: 'file'
	};
	/** The sources links were read from (YouTube, Web). */
	const subtypes = $derived([
		...new Set(links.map((r) => r.subtype).filter((s): s is string => !!s))
	]);
	const shown = $derived(links.filter((r) => !open.tag || r.subtype === open.tag));

	/** What lies within a shelf, listed while it is open. */
	const inside = (shelf: typeof open.shelf, tags: { tag: string; label: string; n: number }[]) =>
		open.shelf === shelf
			? tags.map(({ tag, label, n }) => ({
					...{ key: tag, label, count: n, on: open.tag === tag },
					pick: () => open.go(shelf, open.tag === tag ? null : tag)
				}))
			: undefined;
	const files = $derived<NavItem[]>([
		{ key: 'all', label: 'At a glance', on: !open.shelf, pick: () => open.go(null) },
		...shelves.map((s) => ({
			...{ key: s.type, label: s.name, count: s.files },
			on: open.shelf === s.type && !open.tag,
			pick: () => open.go(s.type),
			inside: inside(
				s.type,
				s.tags.map((t) => ({ tag: t.tag!, label: t.tag!, n: t.files }))
			)
		}))
	]);
	const elsewhere = $derived<NavItem[]>([
		{
			...{ key: 'links', label: 'Links', count: links.length },
			on: open.shelf === 'links' && !open.tag,
			pick: () => open.go('links'),
			inside: inside(
				'links',
				subtypes.map((st) => ({
					tag: st,
					label: subtypeLabel(st),
					n: links.filter((r) => r.subtype === st).length
				}))
			)
		}
	]);

	// What to show is the left aside: our files by type and tag, then what lies elsewhere.
	useShell(() => ({ left: filters }));
</script>

{#if lib.error || stored.error}
	<p class="error" role="alert">{lib.error ?? stored.error}</p>
{/if}

{#if !open.shelf}
	{#if stored.value}
		<Shelves rows={stored.value} />
	{:else if stored.loading}
		<p class="empty" role="status">Loading…</p>
	{/if}
{:else if open.shelf !== 'links'}
	{#key `${open.shelf} ${open.tag}`}
		<FileGrid type={open.shelf} tag={open.tag} {onOpen} />
	{/key}
{:else}
	{@render linked()}
{/if}

{#snippet linked()}
	<div class="grid" aria-busy={lib.loading}>
		{#each shown as r (r.id)}
			{#snippet tile()}
				<span class="tile radius-sm">
					<Icon name={KIND_ICON[r.kind] ?? 'link'} size={20} />
					<span class="type">{r.kind}</span>
				</span>
			{/snippet}
			<Card as="button" class="artifact" onclick={() => onOpen(r.id)}>
				<!-- An image or a link with a picture shows its thumbnail; else the file tile. -->
				{#if r.thumbnail_hash}
					<BlobImage
						class="tile thumb radius-sm"
						hash={r.thumbnail_hash}
						url={r.thumbnail_url}
						alt=""
						loading="lazy"
						fallback={tile}
					/>
				{:else}
					{@render tile()}
				{/if}
				<span class="body">
					<span class="eyebrow text-2xs">
						{r.kind}{#if r.subtype}
							· {subtypeLabel(r.subtype)}
						{/if}
						· {ago(r.created_at)}
					</span>
					<span class="title text-md">{r.title}</span>
					<span class="source text-xs">{artifactSource(r)}</span>
					{#if r.description || r.note}
						<span class="note">{r.description || r.note}</span>
					{/if}
					{#if r.status === 'partial'}
						<span class="partial text-2xs">No transcript or text</span>
					{/if}
				</span>
				<span class="refs chip" title="referenced by">{r.refs}</span>
			</Card>
		{:else}
			{#if !lib.loading}
				<p class="empty">No links yet.</p>
			{/if}
		{/each}
	</div>
{/snippet}

{#snippet filters()}
	<AsideNav heading="Our storage" items={files} />
	<AsideNav heading="Elsewhere" items={elsewhere} />
{/snippet}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
		gap: var(--card-gap);
	}
	.grid :global(.artifact) {
		display: grid;
		grid-template-columns: 3.4rem minmax(0, 1fr) auto;
		gap: 0.8rem;
		align-items: start;
		padding: var(--space-4);
	}
	.grid :global(.tile) {
		height: 3.4rem;
		display: grid;
		place-items: center;
		align-content: center;
		gap: 0.15rem;
		background: var(--sand);
		color: var(--ink);
	}
	.grid :global(.thumb) {
		width: 3.4rem;
		object-fit: cover;
		padding: 0;
	}
	.partial {
		color: var(--ink-2);
	}
	.type {
		max-width: 3rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--text-2xs);
		opacity: 0.8;
	}
	.body {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
	}
	.title {
		color: var(--ink);
		font-weight: 600;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	.source {
		color: var(--ink-2);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.note {
		font-size: var(--text-xs);
		color: var(--ink);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
</style>
