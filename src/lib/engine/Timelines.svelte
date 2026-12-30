<script lang="ts">
	// Timelines: every film there is, the long ones and the shorts, each a card in its own shape that
	// opens its timeline.
	import { type DocRow, MAIN, type Content } from '../../../api/shared';
	import { blobUrl } from '../blobs';
	import Card from '../brand/Card.svelte';
	import { op, query } from '../data.svelte';
	import type { FilmData } from './film';
	import { filmShelves } from './shelves';
	import TimelineViewer from './TimelineViewer.svelte';
	import { docsOf } from './viewed.svelte';

	type Film = Omit<Content, 'data'> & { data: FilmData };
	const docs = docsOf('timeline');
	/** A version never changes, so each is read once. */
	const read = new Map<string, Promise<FilmData>>();
	const dataOf = ({ id, refs }: DocRow): Promise<FilmData> => {
		const at = refs.find((r) => r.name === MAIN)?.version ?? MAIN;
		const known = read.get(`${id}@${at}`);
		if (known) return known;
		const asked = op<Film>('engine.read', { id, at }).then((c) => c.data);
		read.set(`${id}@${at}`, asked);
		// What failed is asked for again with the next look.
		asked.catch(() => read.delete(`${id}@${at}`));
		return asked;
	};
	const films = query(() => {
		const all = docs.value;
		return all
			? Promise.all(all.map(async (d) => ({ id: d.id, title: d.title, ...(await dataOf(d)) })))
			: Promise.resolve(undefined);
	});
	const shelves = $derived(films.value && filmShelves(films.value));
	const error = $derived(docs.error ?? films.error);

	const pictures = new Map<string, Promise<string | null>>();
	const pictureOf = (hash: string) => {
		// Without its picture a card says its words.
		const known = pictures.get(hash) ?? blobUrl(hash).catch(() => null);
		pictures.set(hash, known);
		return known;
	};

	let open = $state<{ id: string; title: string } | null>(null);
	const words = ({ cover }: FilmData) => [...(cover?.lines ?? []), ...(cover?.beside?.lines ?? [])];
</script>

{#if open}
	<TimelineViewer id={open.id} title={open.title} back={() => (open = null)} />
{:else}
	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}
	{#each shelves ?? [] as shelf (shelf.name)}
		<section aria-labelledby={`shelf-${shelf.name}`}>
			<h2 id={`shelf-${shelf.name}`}>{shelf.name}</h2>
			<div class="grid" class:upright={shelf.name !== 'Longform'}>
				{#each shelf.films as film (film.id)}
					<Card
						as="button"
						class="film"
						onclick={() => (open = { id: film.id, title: film.title })}
					>
						<span class="poster radius" class:tall={film.shape === '9:16'} aria-hidden="true">
							{#each words(film) as line, i (i)}
								<span>
									{#each line as part, k (k)}
										<span style:color={part.color}>{part.text} </span>
									{/each}
								</span>
							{:else}
								<span>{film.title}</span>
							{/each}
							{#if film.thumbnail}
								{#await pictureOf(film.thumbnail) then src}
									{#if src}
										<img {src} crossorigin="anonymous" alt="" />
									{/if}
								{/await}
							{/if}
						</span>
						<span class="title text-lg">{film.title}</span>
					</Card>
				{:else}
					<p class="empty">Nothing is on this shelf yet.</p>
				{/each}
			</div>
		</section>
	{:else}
		{#if !error}
			<p class="empty" role="status">Loading…</p>
		{/if}
	{/each}
{/if}

<style>
	section + section {
		margin-top: var(--space-6);
	}
	h2 {
		margin: 0 0 var(--space-4);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
		gap: var(--card-gap);
	}
	.upright {
		grid-template-columns: repeat(auto-fill, minmax(min(180px, 40%), 1fr));
	}
	.grid :global(.film) {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		padding: var(--space-3);
		text-align: left;
	}
	/* What its cover says, in the film's shape: a live picture for every card would hold as many
	   worlds as there are films. */
	.poster {
		position: relative;
		/* The shape is that of the whole card, or the picture loses its edges. */
		box-sizing: border-box;
		container-type: inline-size;
		display: grid;
		align-content: center;
		aspect-ratio: 16 / 9;
		padding: var(--space-4);
		overflow: hidden;
		color: var(--paper);
		background: var(--ink);
	}
	.poster img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.tall {
		aspect-ratio: 9 / 16;
	}
	.poster > span {
		font: 800 11cqw / 1.05 var(--heading);
		letter-spacing: var(--tracking-tight);
		overflow-wrap: anywhere;
	}
	.tall > span {
		font: 800 19cqw / 1.05 var(--heading);
	}
	.title {
		font-family: var(--heading);
		font-weight: 600;
		color: var(--ink);
	}
</style>
