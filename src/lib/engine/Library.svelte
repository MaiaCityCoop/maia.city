<script lang="ts">
	// The Library: everything worlds are made of, shelf by shelf. A shelf opens on the first thing on
	// it; the others, and the parts of the one in view, are the list at the left.
	import type { Manifest } from '../../../api/shared';
	import Card from '../brand/Card.svelte';
	import FaceView from '../faces/FaceView.svelte';
	import AsideNav, { type NavItem } from '../shell/AsideNav.svelte';
	import { Orbit } from './clock.svelte';
	import EngineView from './EngineView.svelte';
	import { type AssetData, dataOf, linked, type ProgramData, type WorldData } from './scene';
	import { type Shelf, shelvesOf } from './shelves';
	import { Stage } from './stage';
	import Viewport from './Viewport.svelte';
	import { docsOf, Viewed } from './viewed.svelte';

	const viewed = new Viewed();
	const orbit = new Orbit();
	const docs = docsOf();
	const shelves = $derived(shelvesOf(docs.value ?? []));
	let open = $state<string | null>(null);
	const shelf = $derived(shelves.find((s) => s.name === open));

	const m = $derived(viewed.manifest);
	const doc = $derived(m?.docs[m.root]);
	const parts = $derived(
		m && doc?.kind === 'asset'
			? dataOf<ProgramData>(linked(m, dataOf<AssetData>(doc).program)).parts
			: []
	);
	const drawn = $derived(
		!!doc && (doc.kind !== 'program' || dataOf<ProgramData>(doc).type === 'shade')
	);
	/** A component of a screen is shown with the data that is its example. */
	const face = $derived(doc?.kind === 'program' ? dataOf<ProgramData>(doc).face : undefined);
	/** Which part stands there alone; null: the pieces among them. */
	let part = $state<string | null>(null);

	/** The parts before the first that covers a whole floor are what stands on it. */
	const PIECES = 6;

	function pick(id: string) {
		part = null;
		orbit.turn = 0.3;
		if (id !== viewed.root) viewed.open(id);
	}
	function enter(s: Shelf) {
		open = s.name;
		pick(s.docs[0].id);
	}

	async function prepare(stage: Stage, manifest: Manifest) {
		const root = manifest.docs[manifest.root];
		if (root.kind === 'world') {
			await stage.show(manifest, dataOf<WorldData>(root));
			return stand();
		}
		const { width, height, large } =
			root.kind === 'program'
				? stage.surface(manifest, root)
				: await stage.lay(manifest, root, part ? [part] : parts, PIECES);
		if (large) return stand();
		orbit.look = [0, height * 0.42, 0];
		orbit.up = 0.42;
		orbit.far = Math.max(width * 1.6, height * 2.8, 0.6);
	}
	/** What is large is seen by somebody who stands in it. */
	function stand() {
		orbit.look = [0, 1.3, 0];
		orbit.up = 0.12;
		orbit.far = 5;
	}

	const inside = $derived<NavItem[]>([
		{ key: '', label: 'together', on: !part, pick: () => (part = null) },
		...parts.map((name) => ({
			key: name,
			label: name.replaceAll('_', ' '),
			on: part === name,
			pick: () => (part = name)
		}))
	]);
	const items = $derived<NavItem[]>(
		(shelf?.docs ?? []).map((d) => ({
			key: d.id,
			label: d.title,
			on: d.id === viewed.root,
			pick: () => pick(d.id),
			inside: d.id === viewed.root && parts.length > 1 ? inside : undefined
		}))
	);
</script>

{#if shelf}
	<EngineView
		heading={shelf.name}
		{viewed}
		source
		around={{
			title: shelf.name,
			back: { to: 'library', onclick: () => (open = null) },
			left: list
		}}
	>
		{#snippet picture(manifest, tag)}
			{#if drawn}
				{#key `${manifest.root} ${part}`}
					<Viewport
						{manifest}
						{tag}
						opens={Stage.open}
						{prepare}
						{orbit}
						label={manifest.docs[manifest.root].title}
						moment={() => ({ second: 0, camera: orbit.camera })}
					/>
				{/key}
			{:else if face}
				<div class="face panel">
					<FaceView
						link={{
							doc: manifest.docs[manifest.root].id,
							at: manifest.docs[manifest.root].version
						}}
						data={JSON.parse(face.example)}
					/>
				</div>
			{:else}
				<p class="empty panel none">
					{manifest.docs[manifest.root].title} has no picture of its own: it works in what uses it.
				</p>
			{/if}
		{/snippet}
	</EngineView>
{:else}
	{#if docs.error}
		<p class="error" role="alert">{docs.error}</p>
	{/if}
	<div class="grid" aria-busy={docs.loading}>
		{#each shelves as s (s.name)}
			<Card as="button" class="shelf" onclick={() => enter(s)}>
				<span class="title text-lg">{s.name}</span>
				<span class="hint text-sm">{s.docs.map((d) => d.title).join(', ')}</span>
				<span class="chip">{s.docs.length}</span>
			</Card>
		{:else}
			<p class="empty" role="status">
				{docs.loading
					? 'Loading…'
					: 'Nothing is here yet. Agents publish it through the MCP server.'}
			</p>
		{/each}
	</div>
{/if}

{#snippet list()}
	<AsideNav heading={shelf?.name ?? 'Library'} {items} />
{/snippet}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
		gap: var(--card-gap);
	}
	.grid :global(.shelf) {
		display: grid;
		grid-template-rows: auto 1fr auto;
		justify-items: start;
		gap: var(--space-2);
		min-height: 9rem;
		padding: var(--space-4);
		text-align: left;
	}
	.title {
		font-family: var(--heading);
		font-weight: 600;
		color: var(--ink);
	}
	.face {
		width: min(36rem, 100%);
		margin: 0 auto;
		padding: 0;
	}
	.none {
		display: grid;
		place-items: center;
		margin: 0;
		padding: var(--space-5);
		text-align: center;
	}
</style>
