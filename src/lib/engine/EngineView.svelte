<script lang="ts">
	// What the engine's three apps have in common: one or two pictures of the document in view, and
	// its versions at the right.
	import type { Snippet } from 'svelte';
	import type { Manifest } from '../../../api/shared';
	import { type Slots, useShell } from '../shell/slots.svelte';
	import Code from './Code.svelte';
	import VersionAside from './VersionAside.svelte';
	import type { Shape } from './shape';
	import type { Viewed } from './viewed.svelte';
	import type { Whole } from './whole.svelte';

	let {
		heading,
		shape,
		viewed,
		whole,
		slim = false,
		source = false,
		picture,
		children,
		around
	}: {
		heading: string;
		/** A film's; without one the pictures take the room there is. */
		shape?: Shape;
		viewed: Viewed;
		/** What can fill the screen with its pictures and what stands under them. */
		whole?: Whole;
		/** What stands under the picture is one line: on a phone's full screen it goes to the top. */
		slim?: boolean;
		/** What it is written in is open from the start. */
		source?: boolean;
		/** One picture; `tag` says which version it is when there are two. */
		picture: Snippet<[Manifest, string | undefined]>;
		/** What stands under the picture. */
		children?: Snippet;
		/** What the app puts round it: its title, the way back, a list at the left. */
		around?: Omit<Slots, 'right'>;
	} = $props();

	const tags = $derived.by(() => {
		const { against, manifest } = viewed;
		if (!against || !manifest) return null;
		const name = (at: string) => (at.includes('@') ? 'the older version' : at);
		const here = viewed.at(against.doc);
		return { here: here.includes('@') ? 'the version in view' : here, there: name(against.at) };
	});

	useShell(() => ({ ...around, right: viewed.manifest ? versions : undefined }));
</script>

<section class="engine" aria-label={heading}>
	{#if viewed.error}
		<p class="error" role="alert">{viewed.error}</p>
	{/if}
	{#if viewed.manifest}
		<div
			class="stage"
			class:whole={whole?.on}
			class:quiet={whole?.quiet}
			class:slim
			{@attach whole?.holds}
		>
			<div
				class="pictures"
				class:two={!!viewed.against}
				class:film={shape}
				class:tall={shape === '9:16'}
			>
				{@render picture(viewed.manifest, tags?.here)}
				{#if viewed.beside}
					{@render picture(viewed.beside, tags?.there)}
				{/if}
			</div>
			{#if children}
				<div class="under">{@render children()}</div>
			{/if}
		</div>
		{#if viewed.doc}
			<Code doc={viewed.doc} open={source} />
		{/if}
	{:else if !viewed.error}
		<p class="empty" role="status">Loading…</p>
	{/if}
</section>

{#snippet versions()}
	<VersionAside {viewed} />
{/snippet}

<style>
	.engine,
	.stage,
	.under {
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
	/* An upright one is as high as the page can show at once. */
	.tall {
		--picture: 9 / 16;
		grid-template-columns: min(100%, 72dvh * 9 / 16);
		justify-content: center;
	}
	@media (min-width: 700px) {
		.two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.tall.two {
			grid-template-columns: repeat(2, minmax(0, 72dvh * 9 / 16));
		}
	}
	/* Over everything, with the picture as large as its shape lets it be. */
	.whole {
		position: fixed;
		inset: 0;
		z-index: var(--z-modal);
		background: black;
	}
	/* The controls lie over a picture that fills the screen: what stands on it is told how high. */
	@media (min-aspect-ratio: 3 / 2) {
		.whole:not(.quiet) {
			--covered: calc(max(var(--space-3), env(safe-area-inset-bottom)) + 4rem);
		}
	}
	.whole:not(.quiet) .tall {
		--covered: calc(max(var(--space-3), env(safe-area-inset-bottom)) + 4rem);
	}
	.whole .pictures {
		height: 100%;
		align-content: center;
		justify-content: center;
	}
	.whole .pictures:not(.film) {
		align-content: stretch;
		justify-content: stretch;
	}
	.whole .film:not(.two) {
		grid-template-columns: min(100%, 100dvh * 16 / 9);
	}
	.whole .tall:not(.two) {
		grid-template-columns: min(100%, 100dvh * 9 / 16);
	}
	.whole :global(figure) {
		border-radius: 0;
		background: black;
	}
	.whole .under {
		position: absolute;
		inset: auto max(var(--space-3), env(safe-area-inset-right))
			max(var(--space-3), env(safe-area-inset-bottom))
			max(var(--space-3), env(safe-area-inset-left));
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius);
		background: var(--paper);
		transition: opacity 0.3s;
	}
	/* A phone has no room for a panel, and its thumbs are at the bottom. */
	@media (pointer: coarse), (max-height: 30rem) {
		.whole.slim .under {
			inset: max(var(--space-2), env(safe-area-inset-top))
				max(var(--space-3), env(safe-area-inset-right)) auto
				max(var(--space-3), env(safe-area-inset-left));
			padding: 0;
			border-radius: 0;
			background: none;
		}
	}
	.quiet {
		cursor: none;
	}
	.quiet .under {
		opacity: 0;
		pointer-events: none;
	}
</style>
