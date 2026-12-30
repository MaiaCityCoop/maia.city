<script lang="ts">
	// What a film's say programs put over its picture, as text of the page: sharp in every size, in
	// every script, and no work for the GPU. They run in a worker of their own, so one that breaks
	// or never ends takes its words away and nothing of the film.
	import { untrack } from 'svelte';
	import type { Manifest } from '../../../api/shared';
	import { action } from '../data.svelte';
	import type { FilmData } from './film';
	import type { Said } from './program';
	import { Programs } from './programs';
	import { styleOf } from './say';
	import { type Asked, type Open, opened, said } from './sayings';

	let {
		manifest,
		film,
		words,
		second,
		world,
		tells
	}: {
		manifest: Manifest;
		film: FilmData;
		/** What its cut says of voices, shots and lines. */
		words: string;
		second: number;
		/** The world's second. */
		world: number;
		/** Told what is said now, for a picture that has the words in it. */
		tells?: (says: Said[]) => void;
	} = $props();

	let wide = $state(0);
	let high = $state(0);
	let covered = $state(0);
	let says = $state.raw<Said[]>([]);
	let drawn = '';

	const programs = new Programs();
	$effect(() => () => programs.close());
	const input: Asked = $derived({
		...{ second, world, words, size: [wide, high] },
		covered: high ? covered / high : 0
	});

	const opening = action((m: Manifest, film: FilmData) => opened(m, film.says));
	const asking = action((open: Open[], now: Asked) => said(programs, open, now));
	let open = $state.raw<Open[]>([]);
	/** What failed is not asked again: the next moment would only fail again. */
	let broken = $state(false);
	const hash = $derived(manifest.hash);
	$effect(() => {
		if (!hash) return;
		let old = false;
		// By its hash: the same version may arrive again, and is no reason to start over.
		void untrack(() => opening.run(manifest, film)).then((all) => {
			if (old) return;
			[open, broken] = [all ?? [], false];
			if (!open.length) says = [];
		});
		return () => {
			old = true;
		};
	});

	/** One question at a time; what the clock did meanwhile is asked next. */
	let busy = $state(false);
	let asked: unknown[] = [];
	$effect(() => {
		const now = [open, input] as const;
		if (busy || broken || !open.length || !high || now.every((v, i) => v === asked[i])) return;
		busy = true;
		asked = [...now];
		void asking.run(...now).then((all) => {
			[busy, broken] = [false, !all];
			const next = JSON.stringify(all ?? []);
			if (next === drawn) return;
			drawn = next;
			says = all ?? [];
		});
	});
	$effect(() => {
		tells?.(says);
		return () => tells?.([]);
	});
	const styled = (style: Record<string, string>) => (node: HTMLElement) => {
		for (const [name, value] of Object.entries(style)) node.style.setProperty(name, value);
	};
	const error = $derived(opening.error ?? asking.error);
</script>

<div class="over" bind:clientWidth={wide} bind:clientHeight={high}>
	<div class="covered" bind:clientHeight={covered}></div>
	{#each says as s, i (i)}
		<p dir="auto" {@attach styled(styleOf(s, high))}>
			{#if s.by}
				<span class="by">{s.by}:</span>
			{/if}
			{s.text}
		</p>
	{/each}
	{#if error}
		<p class="error wrong" role="alert">{error}</p>
	{/if}
</div>

<style>
	.over {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}
	.covered {
		height: var(--covered, 0px);
		transition: height 0.3s;
	}
	p {
		position: absolute;
		width: max-content;
		margin: 0;
		line-height: 1.3;
		text-align: center;
		text-wrap: balance;
		unicode-bidi: isolate;
		will-change: opacity;
	}
	.wrong {
		inset: var(--space-3) auto auto var(--space-3);
		max-width: calc(100% - 2 * var(--space-3));
		white-space: pre-wrap;
		background: var(--paper);
	}
	.by {
		position: absolute;
		clip-path: inset(50%);
	}
</style>
