<script lang="ts">
	// Timelines: every film there is, the long ones and the shorts, each a card in its own shape that
	// opens its timeline.
	import Card from '../brand/Card.svelte';
	import type { FilmData } from './film';
	import Poster from './Poster.svelte';
	import { filmShelves } from './shelves';
	import TimelineViewer from './TimelineViewer.svelte';
	import { readingOf } from './viewed.svelte';

	const films = readingOf<FilmData>('timeline');
	const shelves = $derived(films.value && filmShelves(films.value));
	const error = $derived(films.error);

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
						<Poster thumbnail={film.thumbnail} tall={film.shape === '9:16'}>
							{#each words(film) as line, i (i)}
								<span>
									{#each line as part, k (k)}
										<span style:color={part.color}>{part.text} </span>
									{/each}
								</span>
							{:else}
								<span>{film.title}</span>
							{/each}
						</Poster>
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
	.title {
		font-family: var(--heading);
		font-weight: 600;
		color: var(--ink);
	}
</style>
