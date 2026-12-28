<script lang="ts">
	// What the engine's three apps have in common: the document in view at the top, its
	// versions at the right, one or two pictures of it, and an environment with nothing in it yet.
	import { untrack, type Snippet } from 'svelte';
	import type { DocKind, Manifest } from '../../../api/shared';
	import { useShell } from '../shell/slots.svelte';
	import Chips from './Chips.svelte';
	import Code from './Code.svelte';
	import VersionAside from './VersionAside.svelte';
	import { docsOf, type Viewed } from './viewed.svelte';

	let {
		kind,
		heading,
		viewed,
		picture,
		children
	}: {
		kind: DocKind;
		heading: string;
		viewed: Viewed;
		/** One picture; `tag` says which version it is when there are two. */
		picture: Snippet<[Manifest, string | undefined]>;
		/** What stands under the picture. */
		children?: Snippet;
	} = $props();

	const docs = docsOf();
	const mine = $derived((docs.value ?? []).filter((d) => d.kind === kind));
	$effect(() => {
		const first = mine[0]?.id;
		if (first && !untrack(() => viewed.root)) viewed.open(first);
	});
	const tags = $derived.by(() => {
		const { against, manifest } = viewed;
		if (!against || !manifest) return null;
		const name = (at: string) => (at.includes('@') ? 'the older version' : at);
		const here = viewed.at(against.doc);
		return { here: here.includes('@') ? 'the version in view' : here, there: name(against.at) };
	});

	useShell(() => ({ right: viewed.manifest ? versions : undefined }));
</script>

<section class="engine" aria-label={heading} aria-busy={docs.loading}>
	{#if docs.error ?? viewed.error}
		<p class="error" role="alert">{docs.error ?? viewed.error}</p>
	{/if}
	{#if docs.value && !mine.length}
		<p class="empty">Nothing is here yet. Agents publish it through the MCP server.</p>
	{:else if viewed.manifest}
		{#if mine.length > 1}
			<Chips
				label={heading}
				items={mine.map((d) => ({
					key: d.id,
					label: d.title,
					on: d.id === viewed.root,
					pick: () => viewed.open(d.id)
				}))}
			/>
		{/if}
		<div class="pictures" class:two={!!viewed.against} class:film={kind === 'timeline'}>
			{@render picture(viewed.manifest, tags?.here)}
			{#if viewed.beside}
				{@render picture(viewed.beside, tags?.there)}
			{/if}
		</div>
		{@render children?.()}
		{#if viewed.doc}
			<Code doc={viewed.doc} open={kind === 'asset'} />
		{/if}
	{:else if !docs.error && !viewed.error}
		<p class="empty" role="status">Loading…</p>
	{/if}
</section>

{#snippet versions()}
	<VersionAside {viewed} />
{/snippet}

<style>
	.engine {
		display: grid;
		gap: var(--space-3);
	}
	.pictures {
		display: grid;
		gap: var(--space-3);
		height: min(62dvh, 44rem);
	}
	/* A film has the shape of a film, alone and beside another. */
	.film {
		height: auto;
		--picture: 16 / 9;
	}
	@media (min-width: 700px) {
		.two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
