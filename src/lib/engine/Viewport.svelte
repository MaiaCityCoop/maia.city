<script lang="ts">
	// One picture of a manifest on a canvas of its own, drawn anew whenever its moment or its
	// version changes. What cannot be shown (a program that does not compile, no WebGPU) is said on
	// it, and the last good picture stays.
	import type { Manifest } from '../../../api/shared';
	import { action } from '../data.svelte';
	import type { Orbit } from './clock.svelte';
	import type { Camera } from './film';
	import { Stage } from './stage';

	let {
		manifest,
		label,
		tag,
		moment,
		prepare,
		orbit
	}: {
		manifest: Manifest;
		/** What the picture is, for those who cannot see it. */
		label: string;
		/** Which version it shows, where two stand beside each other. */
		tag?: string;
		moment: () => { second: number; camera: Camera };
		/** Puts the manifest on the stage. */
		prepare: (stage: Stage, manifest: Manifest) => Promise<void>;
		orbit?: Orbit;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let stage = $state.raw<Stage | null>(null);
	let said = $state('Starting…');
	/** Counts what was put on the stage, so that a picture at rest is drawn again after it. */
	let shown = $state(0);

	const opening = action((on: HTMLCanvasElement) => Stage.open(on, (line) => (said = line)));
	const showing = action(async (on: Stage, m: Manifest) => {
		await prepare(on, m);
		shown++;
	});
	const drawing = action((on: Stage, second: number, camera: Camera) => on.draw(second, camera));
	const error = $derived(opening.error ?? showing.error ?? drawing.error);

	$effect(() => {
		if (!canvas) return;
		let gone = false;
		let mine: Stage | undefined;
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

	let drawn = '';
	$effect(() => {
		const on = stage;
		if (!on || !shown) return;
		let frame = requestAnimationFrame(function next() {
			const { second, camera } = moment();
			const box = canvas?.getBoundingClientRect();
			const now = JSON.stringify([shown, second, camera, box?.width, box?.height]);
			if (now !== drawn && !drawing.busy)
				void drawing.run(on, second, camera).then((did) => {
					// What failed is not tried again: the same moment would only fail again.
					if (did !== false) drawn = now;
				});
			frame = requestAnimationFrame(next);
		});
		return () => cancelAnimationFrame(frame);
	});

	function move(e: PointerEvent) {
		if (e.buttons & 1) orbit?.drag(e.movementX, e.movementY);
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

<figure class="radius" class:turns={!!orbit}>
	<canvas
		bind:this={canvas}
		{@attach wheel}
		aria-label={label}
		onpointerdown={(e) => orbit && e.currentTarget.setPointerCapture(e.pointerId)}
		onpointermove={move}
	></canvas>
	{#if tag}
		<figcaption class="chip">{tag}</figcaption>
	{/if}
	{#if error}
		<p class="error said text-sm radius-sm" role="alert">{error}</p>
	{:else if said}
		<p class="said text-sm radius-sm" role="status">{said}</p>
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
	figcaption {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		max-width: calc(100% - 2 * var(--space-3));
		overflow-wrap: anywhere;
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
