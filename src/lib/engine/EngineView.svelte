<script lang="ts">
	// What the engine's three apps have in common: the document in view chosen at the left, its
	// versions at the right, one or two pictures of it, and an environment with nothing in it yet.
	import { untrack, type Snippet } from 'svelte';
	import type { DocKind, Manifest } from '../../../api/shared';
	import Button from '../brand/Button.svelte';
	import { action } from '../data.svelte';
	import AsideNav from '../shell/AsideNav.svelte';
	import { useShell } from '../shell/slots.svelte';
	import { publishStarter } from './starter';
	import VersionAside from './VersionAside.svelte';
	import { docsOf, type Viewed } from './viewed.svelte';

	let {
		kind,
		heading,
		viewed,
		picture,
		aside,
		children
	}: {
		kind: DocKind;
		heading: string;
		viewed: Viewed;
		/** One picture; `tag` says which version it is when there are two. */
		picture: Snippet<[Manifest, string | undefined]>;
		/** More of the left aside, under the list. */
		aside?: Snippet;
		/** What stands under the picture. */
		children?: Snippet;
	} = $props();

	const docs = docsOf();
	const mine = $derived((docs.value ?? []).filter((d) => d.kind === kind));
	$effect(() => {
		const first = mine[0]?.id;
		if (first && !untrack(() => viewed.root)) viewed.open(first);
	});
	let said = $state('');
	const start = action(async () => {
		await publishStarter(
			(docs.value ?? []).map((d) => d.id),
			(line) => (said = line)
		);
		await docs.reload();
	});
	const tags = $derived.by(() => {
		const { against, manifest } = viewed;
		if (!against || !manifest) return null;
		const name = (at: string) => (at.includes('@') ? 'the older version' : at);
		const here = viewed.at(against.doc);
		return { here: here.includes('@') ? 'the version in view' : here, there: name(against.at) };
	});

	useShell(() => ({
		left: mine.length ? left : undefined,
		right: viewed.manifest ? versions : undefined
	}));
</script>

<section class="engine" aria-label={heading} aria-busy={docs.loading}>
	{#if docs.error ?? viewed.error}
		<p class="error" role="alert">{docs.error ?? viewed.error}</p>
	{/if}
	{#if docs.value && !mine.length}
		<div class="narrow centered">
			<p>
				Nothing is here yet. The starter set is a game of chess: its pieces, its rules, its
				materials, a small world and a film of six shots.
			</p>
			<div>
				<Button variant="primary" disabled={start.busy} onclick={() => start.run()}>
					Publish the starter set
				</Button>
			</div>
			{#if start.busy}
				<p role="status">{said}</p>
			{/if}
			{#if start.error}
				<p class="error" role="alert">{start.error}</p>
			{/if}
		</div>
	{:else if viewed.manifest}
		<div class="pictures" class:two={!!viewed.against} class:film={kind === 'timeline'}>
			{@render picture(viewed.manifest, tags?.here)}
			{#if viewed.beside}
				{@render picture(viewed.beside, tags?.there)}
			{/if}
		</div>
		{@render children?.()}
	{:else if !docs.error && !viewed.error}
		<p class="empty" role="status">Loading…</p>
	{/if}
</section>

{#snippet left()}
	<AsideNav
		{heading}
		items={mine.map((d) => ({
			key: d.id,
			label: d.title,
			on: d.id === viewed.root,
			pick: () => viewed.open(d.id)
		}))}
	/>
	{@render aside?.()}
{/snippet}

{#snippet versions()}
	<VersionAside {viewed} />
{/snippet}

<style>
	.engine {
		display: grid;
		gap: var(--space-4);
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
