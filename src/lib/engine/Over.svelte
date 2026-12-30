<script lang="ts">
	// What a film's draw programs put over its world: words that light up as they are said, titles,
	// charts. The same programs draw the films that have no world, on the same paper; here one sees
	// through it.
	import { onDestroy, untrack } from 'svelte';
	import type { Manifest } from '../../../api/shared';
	import { action } from '../data.svelte';
	import type { FilmData } from './film';
	import type { Size } from './pace';
	import { Paper } from './paper';

	let {
		manifest,
		film,
		rows,
		second,
		exact,
		inked
	}: {
		manifest: Manifest;
		film: FilmData;
		/** The film and its timetable, as its programs read them. */
		rows: string;
		second: number;
		/** Just this many pixels, whatever the page shows. */
		exact?: Size | null;
		/** Told of each picture, for one that has it in it; and with nothing when it is over. */
		inked?: (canvas: HTMLCanvasElement | null) => void;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let paper = $state.raw<Paper | null>(null);
	const hash = $derived(manifest.hash);
	const opening = action(async (on: HTMLCanvasElement) => {
		const made = Paper.over(on);
		await made.show(manifest, film, rows);
		return made;
	});
	const drawing = action(async (on: Paper, at: number) => {
		const next = await on.at(at);
		on.exact = exact ?? null;
		if (next && on.draw(next, { camera: [] }) && canvas) inked?.(canvas);
		return true;
	});
	// By its hash: the same version may arrive again, and is no reason to start over.
	$effect(() => {
		if (!canvas || !hash) return;
		const on = canvas;
		let gone = false;
		let mine: Paper | undefined;
		void untrack(() => opening.run(on)).then((made) => {
			if (gone) return made?.close();
			mine = made;
			paper = made ?? null;
		});
		return () => {
			gone = true;
			paper = null;
			mine?.close();
		};
	});
	/** One moment at a time; what the clock did meanwhile is drawn next. What failed is not tried
	 * again: the next moment would only fail again. */
	let busy = $state(false);
	let broken = $state(false);
	let last: unknown[] = [];
	$effect(() => {
		const now = [paper, second, exact] as const;
		if (!paper || busy || broken || now.every((v, i) => v === last[i])) return;
		[busy, last] = [true, [...now]];
		void drawing.run(paper, second).then((did) => ([busy, broken] = [false, !did]));
	});
	onDestroy(() => inked?.(null));
	const error = $derived(opening.error ?? drawing.error);
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>
{#if error}
	<p class="error text-sm radius-sm" role="alert">{error}</p>
{/if}

<style>
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	p {
		position: absolute;
		inset: auto var(--space-3) var(--space-3);
		margin: 0;
		padding: var(--space-3);
		background: var(--paper);
	}
</style>
