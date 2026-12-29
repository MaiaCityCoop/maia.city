<script lang="ts">
	// One picture of a manifest on a canvas of its own, drawn anew whenever its moment or its
	// version changes. What cannot be shown (a program that does not compile, no WebGPU) is said on
	// it, and the last good picture stays.
	import type { Manifest } from '../../../api/shared';
	import { action } from '../data.svelte';
	import type { Orbit } from './clock.svelte';
	import type { Camera } from './film';
	import type { Size } from './pace';
	import { Reporter } from './report';
	import { Stage } from './stage';

	let {
		manifest,
		label,
		tag,
		moment,
		prepare,
		orbit,
		most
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
		/** Never more pixels than this, however large it is shown. */
		most?: Size;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let stage = $state.raw<Stage | null>(null);
	let said = $state('Starting…');
	/** Counts what was put on the stage, so that a picture at rest is drawn again after it. */
	let shown = $state(0);

	const opening = action((on: HTMLCanvasElement) => Stage.open(on, (line) => (said = line)));
	let reporter: Reporter | undefined;
	const showing = action(async (on: Stage, m: Manifest) => {
		const began = performance.now();
		reporter?.left();
		reporter = new Reporter(m, () => [canvas?.width || 1, canvas?.height || 1]);
		await prepare(on, m);
		reporter.loaded(performance.now() - began);
		shown++;
	});
	const drawing = action((on: Stage, second: number, camera: Camera) =>
		on.draw(second, camera, most)
	);
	const error = $derived(opening.error ?? showing.error ?? drawing.error);
	$effect(() => {
		if (error) reporter?.failed(error);
	});
	$effect(() => {
		const seen = () => (document.hidden ? reporter?.left() : reporter?.mark());
		document.addEventListener('visibilitychange', seen);
		addEventListener('pagehide', seen);
		return () => {
			document.removeEventListener('visibilitychange', seen);
			removeEventListener('pagehide', seen);
			reporter?.left();
		};
	});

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
		let frame = requestAnimationFrame(function next(at) {
			const { second, camera } = moment();
			const box = canvas?.getBoundingClientRect();
			const now = JSON.stringify([shown, second, camera, box?.width, box?.height]);
			if (now === drawn) reporter?.still();
			else if (!drawing.busy)
				void drawing.run(on, second, camera).then((did) => {
					// What failed is not tried again: the same moment would only fail again.
					if (did !== null) drawn = now;
					if (!did) return;
					const { gpu, ...what } = did;
					const ms = reporter?.picture({ now: at, second, level: on.pace.level, ...what });
					if (ms) on.pace.tell('picture', ms);
					void gpu.then((took) => {
						reporter?.gpu(took);
						on.pace.tell('gpu', took);
					});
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
