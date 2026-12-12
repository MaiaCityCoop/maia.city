<script lang="ts">
	// I-113: the memory map. Cells are memories (size: strength, brightness: reach, warm glow after
	// a recall), fibres are links. Drag to turn, wheel or pinch to zoom (wheel only while the map has
	// focus), arrows and + - 0 from the keyboard, hover to light a memory and its ties, click to open
	// it. Loaded only when opened; it reads brain.graph and writes nothing.
	import { op, query } from './data.svelte';
	import { onMount } from 'svelte';
	import * as g from './brain-graph';

	let { memory, onMemory }: { memory: string | null; onMemory: (id: string) => void } = $props();

	let canvas = $state<HTMLCanvasElement>();
	const graph = query(() => op<{ nodes: g.GNode[]; links: g.GLink[] }>('brain.graph'));
	const data = $derived(graph.value);
	const error = $derived(graph.error);
	let cam = $state.raw<g.Camera>(g.HOME);
	let hover = $state(-1);
	let size = $state({ w: 0, h: 0 });

	const pos = $derived(data ? g.layout(data.nodes, data.links) : []);
	const ties = $derived(data ? g.edges(data.nodes, data.links) : []);
	const regions = $derived(
		data ? g.regions(data.nodes, g.clusters(data.nodes, data.links), pos) : []
	);
	const points = $derived(pos.map((q) => g.project(q, cam, size.w, size.h)));
	const lit = $derived.by(() => {
		const at = data?.nodes.findIndex((n) => n.id === memory) ?? -1;
		const i = hover >= 0 ? hover : at;
		if (i < 0) return null;
		return new Set([i, ...ties.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))]);
	});

	onMount(() => {
		const ro = new ResizeObserver(([e]) => {
			size = { w: e.contentRect.width, h: e.contentRect.height };
		});
		ro.observe(canvas!);
		return () => ro.disconnect();
	});

	$effect(() => draw(canvas, points, lit));

	function draw(el: HTMLCanvasElement | undefined, pts: typeof points, on: Set<number> | null) {
		const ctx = el?.getContext('2d');
		if (!el || !ctx || !data) return;
		const dpr = Math.min(2, devicePixelRatio || 1);
		el.width = size.w * dpr;
		el.height = size.h * dpr;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalCompositeOperation = 'lighter';
		// Canvas requires resolved colors, not CSS custom property references.
		const style = getComputedStyle(el);
		const token = (name: string) => style.getPropertyValue(name).trim();
		const link = token('--memory-link');
		const cold = `color-mix(in srgb, ${link} 72%, ${token('--white')})`;
		const hot = token('--glow');
		ctx.strokeStyle = link;
		const dim = (i: number) => (on && !on.has(i) ? 0.25 : 1);
		for (const [a, b, w] of ties) {
			const [p, q] = [pts[a], pts[b]];
			if (!p || !q) continue;
			ctx.globalAlpha = (0.08 + 0.25 * w) * Math.min(dim(a), dim(b));
			ctx.beginPath();
			ctx.moveTo(p[0], p[1]);
			ctx.lineTo(q[0], q[1]);
			ctx.stroke();
		}
		data.nodes.forEach((n, i) => {
			const p = pts[i];
			if (!p) return;
			const warm = g.warmth(n);
			ctx.globalAlpha = g.brightness(n) * dim(i);
			ctx.fillStyle = `color-mix(in srgb, ${hot} ${warm * 100}%, ${cold})`;
			ctx.beginPath();
			ctx.arc(p[0], p[1], g.radius(n) * p[2] * (n.lesson ? 0.8 : 1), 0, 7);
			ctx.fill();
		});
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 0.75;
		ctx.fillStyle = token('--navy-ink');
		ctx.font = `12px ${token('--sans')}`;
		ctx.textAlign = 'center';
		for (const r of regions.slice(0, 8)) {
			const p = g.project(r.center, cam, size.w, size.h);
			if (p) ctx.fillText(r.name, p[0], p[1] - 14);
		}
	}

	// Pointers: one drags to turn, two pinch to zoom; a short press without moving opens a memory.
	const down = new Map<number, [number, number]>();
	let moved = 0;
	function pointerdown(e: PointerEvent) {
		canvas?.setPointerCapture(e.pointerId);
		down.set(e.pointerId, [e.offsetX, e.offsetY]);
		moved = 0;
	}
	function pointermove(e: PointerEvent) {
		const last = down.get(e.pointerId);
		if (!last) return void (hover = g.pick(points, e.offsetX, e.offsetY));
		const [dx, dy] = [e.offsetX - last[0], e.offsetY - last[1]];
		moved += Math.abs(dx) + Math.abs(dy);
		const [other] = [...down].filter(([id]) => id !== e.pointerId);
		if (other) {
			const before = Math.hypot(last[0] - other[1][0], last[1] - other[1][1]);
			const after = Math.hypot(e.offsetX - other[1][0], e.offsetY - other[1][1]);
			cam = g.zoomBy(cam, after / Math.max(1, before));
		} else cam = g.turn(cam, dx, dy);
		down.set(e.pointerId, [e.offsetX, e.offsetY]);
	}
	function pointerup(e: PointerEvent) {
		down.delete(e.pointerId);
		if (moved > 6 || !data) return;
		const i = g.pick(points, e.offsetX, e.offsetY);
		if (i >= 0) onMemory(data.nodes[i].id);
	}
	function wheel(e: WheelEvent) {
		if (document.activeElement !== canvas && !e.ctrlKey) return;
		e.preventDefault();
		cam = g.zoomBy(cam, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
	}
	const KEYS: Record<string, (c: g.Camera) => g.Camera> = {
		ArrowLeft: (c) => g.turn(c, -20, 0),
		ArrowRight: (c) => g.turn(c, 20, 0),
		ArrowUp: (c) => g.turn(c, 0, -20),
		ArrowDown: (c) => g.turn(c, 0, 20),
		'+': (c) => g.zoomBy(c, 1.2),
		'=': (c) => g.zoomBy(c, 1.2),
		'-': (c) => g.zoomBy(c, 1 / 1.2),
		'0': () => g.HOME
	};
	function keydown(e: KeyboardEvent) {
		const k = KEYS[e.key];
		if (!k) return;
		e.preventDefault();
		cam = k(cam);
	}
</script>

<div class="stage radius-card">
	{#if error}
		<p class="error padded" role="alert">{error}</p>
	{/if}
	<canvas
		bind:this={canvas}
		tabindex="0"
		aria-busy={graph.loading}
		aria-label="Map of the shared brain. Drag to turn, arrows and plus or minus from the keyboard."
		onpointerdown={pointerdown}
		onpointermove={pointermove}
		onpointerup={pointerup}
		onpointerleave={() => (hover = -1)}
		onwheel={wheel}
		onkeydown={keydown}
	></canvas>
	<p class="caption text-sm">
		{#if !data && graph.loading}
			<span role="status">Loading memories…</span>
		{:else if data && !data.nodes.length}
			No memories yet.
		{:else if hover >= 0 && data?.nodes[hover]}
			{data.nodes[hover].words}
		{:else if data}
			{data.nodes.length} memories, {data.links.length} links
		{/if}
	</p>
	{#if cam !== g.HOME}
		<button type="button" class="home text-sm" onclick={() => (cam = g.HOME)}>Recenter</button>
	{/if}
</div>

<style>
	.stage {
		position: relative;
		margin-bottom: 1rem;
		background: radial-gradient(120% 90% at 50% 40%, var(--night-2), var(--night) 70%);
		overflow: hidden;
	}
	canvas {
		display: block;
		width: 100%;
		height: min(70vh, 560px);
		touch-action: none;
		cursor: grab;
	}
	canvas:focus-visible {
		outline: 2px solid var(--amber);
		outline-offset: -2px;
	}
	.caption {
		position: absolute;
		left: 1rem;
		bottom: 0.6rem;
		right: 7rem;
		margin: 0;
		color: color-mix(in srgb, var(--navy-ink) 75%, transparent);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.home {
		position: absolute;
		right: 0.8rem;
		bottom: 0.5rem;
	}
</style>
