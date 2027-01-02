<script lang="ts" generics="S extends Screen">
	// One picture of a manifest on a canvas of its own, drawn anew whenever its moment or its
	// version changes. What cannot be shown (a program that does not compile, no WebGPU) is said on
	// it, and the last good picture stays.
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { Manifest } from '../../../api/shared';
	import { untrack } from 'svelte';
	import { action } from '../data.svelte';
	import { Again } from './again';
	import type { Clock } from './clock.svelte';
	import type { Size } from './pace';
	import { Reporter } from './report';
	import type { Shown } from './cut';
	import type { Screen } from './stage';

	let {
		manifest,
		opens,
		label,
		tag,
		moment,
		prepare,
		orbit,
		hand,
		clock,
		most,
		exact,
		drawn,
		children
	}: {
		manifest: Manifest;
		/** What shows it on the canvas: a stage for a world, paper for what is drawn. */
		opens: (on: HTMLCanvasElement, say: (line: string) => void) => Promise<S>;
		/** What the picture is, for those who cannot see it. */
		label: string;
		/** Which version it shows, where two stand beside each other. */
		tag?: string;
		/** None: nothing new to draw yet. */
		moment: () => Shown | null;
		/** Puts the manifest on the stage. */
		prepare: (stage: S, manifest: Manifest) => Promise<void>;
		/** What a drag and a wheel on the picture do: turn it, or look round and walk in it. */
		orbit?: { drag(x: number, y: number): void; zoom(by: number): void };
		/** What a hand on the picture does, where it does not turn it. */
		hand?: Attachment<HTMLCanvasElement>;
		/** What `moment` goes by: it stands still until there is a picture. */
		clock?: Clock;
		/** Never more pixels than this, however large it is shown. */
		most?: Size;
		/** Just this many pixels, whatever the page shows. */
		exact?: Size | null;
		/** Told of each picture at once, while it is still on the canvas. */
		drawn?: (canvas: HTMLCanvasElement, shown: Shown) => void;
		/** What lies over the picture. */
		children?: Snippet;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let stage = $state.raw<S | null>(null);
	let said = $state('Starting…');
	/** Counts what was put on the stage, so that a picture at rest is drawn again after it. */
	let shown = $state(0);

	const opening = action((on: HTMLCanvasElement) => opens(on, (line) => (said = line)));
	let reporter: Reporter | undefined;
	const me = {};
	const showing = action(async (on: S, m: Manifest) => {
		clock?.wait(me, true);
		const began = performance.now();
		reporter?.left();
		const size = (): [number, number] => [canvas?.width || 1, canvas?.height || 1];
		reporter = new Reporter(m, size, () => ({
			sound: clock?.sound?.went(),
			clips: clock?.clips.went()
		}));
		await prepare(on, m);
		reporter.loaded(performance.now() - began, on.loading);
		shown++;
	});
	const working = action((on: Screen, now: Shown) => on.at(now.second, now.cover));
	const drawing = action(async (on: Screen, moved: unknown, now: Shown) => {
		on.exact = exact ?? null;
		const did = on.draw(moved, now, most);
		if (did && canvas) drawn?.(canvas, now);
		return did;
	});
	const again = new Again();
	/** How often it was put up anew, and whether it is just now: until then its last words are old. */
	let turn = $state(0);
	let anew = $state(false);
	let ended = $state<string | null>(null);
	const old = $derived(anew ? null : (working.error ?? drawing.error));
	const error = $derived(ended ?? opening.error ?? showing.error ?? old);
	/** A browser may take the GPU away at any moment: all is put up anew, and goes on where it was. */
	function revive(on: Screen | null) {
		if (!on?.gone || on !== stage) return false;
		reporter?.failed(on.gone);
		if (!again.may(performance.now())) {
			ended = on.gone;
			return false;
		}
		clock?.wait(me, true);
		[said, anew, stage] = ['Starting…', true, null];
		turn++;
		return true;
	}
	$effect(() => {
		if (!error || untrack(() => revive(stage))) return;
		reporter?.failed(error);
		clock?.wait(me, false);
	});
	$effect(() => {
		const seen = () => (document.hidden ? reporter?.left() : reporter?.mark());
		document.addEventListener('visibilitychange', seen);
		addEventListener('pagehide', seen);
		return () => {
			document.removeEventListener('visibilitychange', seen);
			removeEventListener('pagehide', seen);
			reporter?.left();
			clock?.wait(me, false);
		};
	});

	$effect(() => {
		if (!canvas || turn < 0) return;
		let gone = false;
		let mine: S | undefined;
		void opening.run(canvas).then((s) => {
			if (gone) return s?.close();
			mine = s;
			stage = s ?? null;
		});
		return () => {
			gone = true;
			stage = null;
			mine?.close();
		};
	});

	/** One version after the other: the stage is put up by one at a time. */
	let last: Promise<void> = Promise.resolve();
	const hash = $derived(manifest.hash);
	$effect(() => {
		const on = stage;
		if (!on || !hash) return;
		let old = false;
		last = last.then(async () => {
			if (old) return;
			await showing.run(on, manifest);
			said = '';
		});
		return () => {
			old = true;
		};
	});

	type Next = { now: Shown; moved: unknown };
	async function show(on: Screen, { now, moved }: Next, at: number, beat: number) {
		const level = on.pace.level;
		// Handed to the GPU before anything is awaited, in the display's own beat.
		const did = await drawing.run(on, moved, now);
		if (!did) return;
		anew = false;
		const { gpu, ...what } = did;
		const ms = reporter?.picture({ now: at, second: now.second, level, beat, ...what });
		if (ms) on.pace.tell('picture', ms);
		const took = await gpu;
		clock?.wait(me, false);
		reporter?.gpu(took);
		reporter?.passes(on.passes());
		on.pace.tell('gpu', took);
	}
	// Each beat draws what was worked out since the last one, then has the next worked out: always
	// one beat behind, and so never now and then.
	$effect(() => {
		const on = stage;
		if (!on || !shown) return;
		let asked = '';
		let next: Next | null = null;
		let [last, longest] = [Number.POSITIVE_INFINITY, 0];
		let frame = requestAnimationFrame(function beat(at) {
			if (on.gone) return void revive(on);
			frame = requestAnimationFrame(beat);
			[last, longest] = [at, Math.max(longest, at - last)];
			if (next && on.free) {
				void show(on, next, at, longest);
				[next, longest] = [null, 0];
			}
			if (next || working.busy) return;
			const now = moment();
			if (!now) return;
			const box = canvas?.getBoundingClientRect();
			const ask = JSON.stringify([now, box?.width, box?.height]);
			// What failed is not tried again: the same moment would only fail again.
			if (ask === asked) return reporter?.still();
			asked = ask;
			void working.run(on, now).then((moved) => {
				if (moved) next = { now, moved };
			});
		});
		return () => cancelAnimationFrame(frame);
	});

	/** Where each finger was last: not every phone says how far one moved. */
	const fingers = new Map<number, readonly [number, number]>();
	function press(e: PointerEvent & { currentTarget: HTMLCanvasElement }) {
		if (!orbit) return;
		e.currentTarget.setPointerCapture(e.pointerId);
		fingers.set(e.pointerId, [e.clientX, e.clientY]);
	}
	function move(e: PointerEvent) {
		const was = fingers.get(e.pointerId);
		if (!was || !(e.buttons & 1)) return;
		fingers.set(e.pointerId, [e.clientX, e.clientY]);
		orbit?.drag(e.clientX - was[0], e.clientY - was[1]);
	}
	function wheel(node: HTMLCanvasElement) {
		const zoom = (e: WheelEvent) => {
			e.preventDefault();
			orbit?.zoom(e.deltaY);
		};
		if (orbit) node.addEventListener('wheel', zoom, { passive: false });
		return () => node.removeEventListener('wheel', zoom);
	}
</script>

<figure class="radius" class:turns={!!orbit} class:held={!!hand}>
	<canvas
		bind:this={canvas}
		{@attach wheel}
		{@attach hand}
		aria-label={label}
		onpointerdown={press}
		onpointermove={move}
		onlostpointercapture={(e) => fingers.delete(e.pointerId)}
	></canvas>
	{@render children?.()}
	{#if tag}
		<figcaption class="chip">{tag}</figcaption>
	{/if}
	{#if error}
		<p class="error said text-sm radius-sm" role="alert">{error}</p>
	{:else if said}
		<p class="busy" role="status">{said}</p>
	{/if}
</figure>

<style>
	figure {
		position: relative;
		margin: 0;
		min-width: 0;
		min-height: 9rem;
		aspect-ratio: var(--picture, auto);
		overflow: hidden;
		background: var(--sand);
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}
	.turns canvas {
		cursor: grab;
		touch-action: none;
	}
	.held canvas {
		cursor: pointer;
		touch-action: pan-y;
	}
	figcaption {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		max-width: calc(100% - 2 * var(--space-3));
		overflow-wrap: anywhere;
	}
	/* Over all of the picture, so that nobody takes one that is still being made for a broken one. */
	.busy {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		margin: 0;
		padding: var(--space-5);
		font: 600 var(--text-display) / 1.12 var(--heading);
		letter-spacing: var(--tracking-tight);
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
		color: var(--paper);
		background: color-mix(in srgb, var(--ink) 68%, transparent);
		pointer-events: none;
	}
	.said {
		position: absolute;
		inset: auto var(--space-3) var(--space-3);
		margin: 0;
		padding: var(--space-3);
		max-height: 60%;
		overflow: auto;
		white-space: pre-wrap;
		background: var(--paper);
	}
</style>
