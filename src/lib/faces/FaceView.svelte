<script lang="ts">
	// One component of a screen: its program's picture, and a button on each spot that can be picked.
	// What a button is called comes from the data, never from the program, so a hand, a voice and an
	// agent all pick what is really there.
	import { tick } from 'svelte';
	import { alongSpots, type Data, type Link } from '../../../api/shared';
	import { query } from '../data.svelte';
	import { drawn, paint, pictureOf } from './draw';

	let {
		link,
		data,
		onpick,
		onpull,
		ondrawn,
		busy = false
	}: {
		link: Link;
		data: Data;
		onpick?: (item: string) => void;
		/** Told where a hand that goes over its spots is: 1.5 is half way from the second to the third. */
		onpull?: (at: number) => void;
		/** Told when it has its height. */
		ondrawn?: () => void;
		busy?: boolean;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let wide = $state(0);
	const box = $derived(Math.floor(wide));
	const face = query(async () => {
		if (box < 1) return null;
		// A picture that does not come leaves its place empty; the words stay.
		const picture = pictureOf(data).catch(() => null);
		const [d, clip] = await Promise.all([drawn(link, data, box), picture]);
		return { high: d.high, spots: d.spots, paint: (on: HTMLCanvasElement) => paint(on, d, clip) };
	});
	const now = $derived(face.value);

	function pulls(node: HTMLElement) {
		let held: number | null = null;
		const to = (e: PointerEvent) =>
			now && onpull?.(alongSpots(now.spots, e.clientX - node.getBoundingClientRect().x));
		const down = (e: PointerEvent) => {
			held = e.pointerId;
			node.setPointerCapture(held);
			to(e);
		};
		const move = (e: PointerEvent) => e.pointerId === held && to(e);
		const up = () => (held = null);
		node.addEventListener('pointerdown', down);
		node.addEventListener('pointermove', move);
		node.addEventListener('lostpointercapture', up);
		return () => {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointermove', move);
			node.removeEventListener('lostpointercapture', up);
		};
	}
	$effect(() => {
		if (!canvas || !now) return;
		now.paint(canvas);
		void tick().then(ondrawn);
	});
</script>

<div class="face" bind:clientWidth={wide}>
	<canvas bind:this={canvas} style:height="{now?.high ?? 96}px" aria-hidden="true"></canvas>
	{#if now && onpull}
		<div class="pulled" {@attach pulls}></div>
	{:else if now && onpick}
		{#each now.spots as s (s.item)}
			<button
				type="button"
				class="spot radius-sm"
				aria-label={s.label}
				disabled={busy}
				style:left="{s.x}px"
				style:top="{s.y}px"
				style:width="{s.w}px"
				style:height="{s.h}px"
				onclick={() => onpick(s.item)}
			></button>
		{/each}
	{/if}
	{#if face.error}
		<p class="error" role="alert">This part cannot be shown: {face.error}</p>
	{/if}
</div>

<style>
	.face {
		position: relative;
		min-width: 0;
	}
	canvas {
		display: block;
		width: 100%;
	}
	.pulled {
		position: absolute;
		inset: 0;
		cursor: ew-resize;
		touch-action: none;
	}
	.spot {
		position: absolute;
	}
	.spot:disabled {
		opacity: 1;
	}
	.spot:not(:disabled):hover {
		background: color-mix(in srgb, var(--ink) 7%, transparent);
	}
</style>
