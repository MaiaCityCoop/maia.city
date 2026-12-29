<script lang="ts">
	// What a film's say programs put over its picture, as text of the page: sharp in every size, in
	// every script, and no work for the GPU. They run in a worker of their own, so one that breaks
	// or never ends takes its words away and nothing of the film.
	import { untrack } from 'svelte';
	import type { Manifest } from '../../../api/shared';
	import { action } from '../data.svelte';
	import type { FilmData } from './film';
	import type { Said } from './program';
	import { Programs, wasmOf } from './programs';
	import { styleOf } from './say';
	import { linked, settings } from './scene';

	let {
		manifest,
		film,
		words,
		second,
		world
	}: {
		manifest: Manifest;
		film: FilmData;
		/** What its cut says of voices, shots and lines. */
		words: string;
		second: number;
		/** The world's second. */
		world: number;
	} = $props();

	let wide = $state(0);
	let high = $state(0);
	let covered = $state(0);
	let says = $state.raw<Said[]>([]);
	let drawn = '';

	const programs = new Programs();
	$effect(() => () => programs.close());
	const input = $derived({
		tick: Math.round(second * 60),
		text: words,
		picture: {
			picture_wide: wide,
			picture_high: high,
			picture_covered: high ? covered / high : 0,
			world_second: world
		}
	});

	const opening = action((m: Manifest, all: NonNullable<FilmData['says']>) =>
		Promise.all(
			all.map(async ({ program, params }) => {
				const doc = linked(m, program);
				return { doc, own: settings(doc, params), ...(await wasmOf(doc, () => {})) };
			})
		)
	);
	type Open = NonNullable<Awaited<ReturnType<typeof opening.run>>>;
	const asking = action((open: Open, { tick, text, picture }: typeof input) =>
		Promise.all(
			open.map(async ({ doc, own, key, wasm }) => {
				const given = { seed: 1, tick, params: { ...own, ...picture }, text };
				const { answer } = await programs.run(key, wasm, given);
				if (!('says' in answer)) throw new Error(`${doc.title} says nothing`);
				return answer.says;
			})
		)
	);
	let open = $state.raw<Open>([]);
	/** What failed is not asked again: the next moment would only fail again. */
	let broken = $state(false);
	const hash = $derived(manifest.hash);
	$effect(() => {
		if (!hash) return;
		let old = false;
		// By its hash: the same version may arrive again, and is no reason to start over.
		void untrack(() => opening.run(manifest, film.says ?? [])).then((all) => {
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
			says = all?.flat() ?? [];
		});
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
