<script lang="ts">
	// I-317: our own small canvas, Svelte Flow's essence for a read-only graph. One viewport
	// { x, y, zoom } moves the node layer and the edge layer together with one CSS transform; a drag
	// pans, the wheel and a pinch zoom around the pointer; fit view frames the whole graph. Edges are
	// beziers in one SVG under the nodes, labelled at their middle; a minimap on wide screens shows
	// the graph and the part on screen, and a drag on it pans. Nothing is dragged, connected or edited.
	// I-369: a story fits at no less than READABLE, so its text never reads under 11 px: it fits the
	// height and the rest scrolls; its lanes are frames under the arrows, its loops dip under the steps.
	import { bezier, fitView, loop, visible, zoomAt, type View } from './geometry';
	import FlowNodeView from './FlowNode.svelte';
	import { anchors, type FlowNode, type Graph } from './graph';
	import type { Lit } from './route';

	let {
		graph,
		lit,
		selected,
		onSelect,
		readable = 0
	}: {
		graph: Graph;
		lit: Lit;
		selected: string | null;
		onSelect: (node: FlowNode) => void;
		/** The least zoom a fit may use (READABLE for a story); 0: fit the whole graph. */
		readable?: number;
	} = $props();

	let box = $state<HTMLDivElement>();
	let width = $state(0);
	let height = $state(0);
	let view = $state<View>({ x: 0, y: 0, zoom: 1 });

	const byId = $derived(new Map(graph.nodes.map((n) => [n.id, n])));
	const edges = $derived(
		graph.edges.map((e) => ({ e, ...(e.loop ? loop : bezier)(...anchors(byId, e)) }))
	);
	const shown = $derived(visible(view, width, height));
	const framed = (n: FlowNode) => n.type === 'actor' || n.type === 'lane';
	const frames = $derived(graph.nodes.filter(framed));
	const inner = $derived(graph.nodes.filter((n) => !framed(n)));

	// Fit when a new graph comes, or once the canvas has its size.
	let fitted: Graph | null = null;
	$effect(() => {
		if (!width || !height || fitted === graph) return;
		fitted = graph;
		const v = fitView(graph.bounds, width, height);
		if (readable) {
			view = readableView();
			return;
		}
		// A phone: where the whole graph would be too small to read, start readable at its left
		// edge, the triggers, centred in height; a pinch or Fit shows the rest.
		const z = 0.65;
		view =
			width < 600 && v.zoom < z
				? {
						zoom: z,
						x: 12 - graph.bounds.x * z,
						y: height / 2 - (graph.bounds.y + graph.bounds.h / 2) * z
					}
				: v;
	});
	/** At the readable zoom: centred where the graph fits, else from its left edge or its top. */
	function readableView(): View {
		const b = graph.bounds;
		const z = readable;
		const x = b.w * z + 24 <= width ? (width - b.w * z) / 2 : 12;
		const y = b.h * z + 24 <= height ? (height - b.h * z) / 2 : 12;
		return { zoom: z, x: x - b.x * z, y: y - b.y * z };
	}
	const fit = () => (view = readable ? readableView() : fitView(graph.bounds, width, height));
	const zoomBy = (f: number) => (view = zoomAt(view, width / 2, height / 2, f));

	// Pointers down on the canvas: one pans, two pinch. A press that moves less than a few pixels
	// stays a tap on the node under it.
	const pointers = new Map<number, { x: number; y: number }>();
	let moved = 0;
	const at = (e: PointerEvent | WheelEvent) => {
		const r = box!.getBoundingClientRect();
		return { x: e.clientX - r.left, y: e.clientY - r.top };
	};
	function down(e: PointerEvent) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		pointers.set(e.pointerId, at(e));
		if (pointers.size === 1) moved = 0;
	}
	function move(e: PointerEvent) {
		const p = pointers.get(e.pointerId);
		if (!p) return;
		const q = at(e);
		if (pointers.size === 1) {
			moved += Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
			if (moved > 4) {
				if (!box!.hasPointerCapture(e.pointerId)) box!.setPointerCapture(e.pointerId);
				view = { ...view, x: view.x + q.x - p.x, y: view.y + q.y - p.y };
			}
		} else if (pointers.size === 2) {
			const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
			const before = Math.hypot(p.x - other.x, p.y - other.y);
			const after = Math.hypot(q.x - other.x, q.y - other.y);
			moved = Infinity;
			if (before > 0) view = zoomAt(view, (q.x + other.x) / 2, (q.y + other.y) / 2, after / before);
		}
		pointers.set(e.pointerId, q);
	}
	const up = (e: PointerEvent) => pointers.delete(e.pointerId);
	function wheel(e: WheelEvent) {
		e.preventDefault();
		// A story reads at its readable zoom: the wheel scrolls it (shift for sideways), a pinch or
		// ctrl+wheel zooms; the states canvas zooms on the wheel.
		if (readable && !e.ctrlKey) {
			const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
			const dy = e.shiftKey ? 0 : e.deltaY;
			view = { ...view, x: view.x - dx, y: view.y - dy };
			return;
		}
		const p = at(e);
		view = zoomAt(view, p.x, p.y, Math.exp(-e.deltaY * 0.0015));
	}
	const pick = (n: FlowNode) => moved <= 4 && onSelect(n);

	// The minimap: the whole graph in a small SVG; a press or drag there centres the view on it.
	let mini = $state<SVGSVGElement>();
	let miniDown = false;
	function centreOn(e: PointerEvent) {
		const m = mini!.getScreenCTM();
		if (!m) return;
		const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
		view = { ...view, x: width / 2 - p.x * view.zoom, y: height / 2 - p.y * view.zoom };
	}
	const b = $derived(graph.bounds);
</script>

<div
	class="canvas radius-card"
	bind:this={box}
	bind:clientWidth={width}
	bind:clientHeight={height}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
	onpointerleave={up}
	onwheel={wheel}
	role="group"
	aria-label={readable
		? 'Flow story: drag or scroll to move along it, pinch to zoom, tap a step to inspect it'
		: 'Flow canvas: drag to pan, scroll or pinch to zoom, tap a node to inspect it'}
>
	{#snippet drawn(n: FlowNode)}
		<FlowNodeView
			node={n}
			lit={lit.nodes.has(n.id)}
			here={lit.here === n.id}
			why={lit.waits.get(n.id)}
			selected={selected === n.id}
			onpick={() => pick(n)}
		/>
	{/snippet}
	<div class="layer" style:transform="translate({view.x}px, {view.y}px) scale({view.zoom})">
		<!-- Frames under the edges, so the transitions between their states show; the rest above. -->
		{#each frames as n (n.id)}
			{@render drawn(n)}
		{/each}
		<svg class="edges" width={b.x + b.w} height={b.y + b.h} aria-hidden="true">
			<defs>
				<marker
					id="flow-arrow"
					viewBox="0 0 10 10"
					refX="9"
					refY="5"
					markerWidth="7"
					markerHeight="7"
					orient="auto-start-reverse"
				>
					<path class="head" d="M0,0 L10,5 L0,10 z" />
				</marker>
			</defs>
			{#each edges as { e, path, mid } (e.id)}
				<path
					d={path}
					class:lit={lit.edges.has(e.id)}
					class:active={e.active}
					class:back={e.back}
					class:loop={e.loop}
					data-when={e.when}
					marker-end={e.when || e.loop ? 'url(#flow-arrow)' : undefined}
				/>
				{#if e.label}
					<text class="text-xs" x={mid[0]} y={mid[1] - 4} class:lit={lit.edges.has(e.id)}>
						{e.label}
					</text>
				{/if}
			{/each}
		</svg>
		{#each inner as n (n.id)}
			{@render drawn(n)}
		{/each}
	</div>

	<div class="controls">
		<button
			class="text-sm radius-sm"
			type="button"
			aria-label="Zoom in"
			onclick={() => zoomBy(1.25)}
		>
			+
		</button>
		<button
			class="text-sm radius-sm"
			type="button"
			aria-label="Zoom out"
			onclick={() => zoomBy(0.8)}
		>
			&minus;
		</button>
		<button class="text-sm radius-sm" type="button" aria-label="Fit the whole flow" onclick={fit}>
			Fit
		</button>
	</div>

	<svg
		class="minimap"
		bind:this={mini}
		viewBox="{b.x - 40} {b.y - 40} {b.w + 80} {b.h + 80}"
		role="presentation"
		onpointerdown={(e) => {
			e.stopPropagation();
			miniDown = true;
			mini!.setPointerCapture(e.pointerId);
			centreOn(e);
		}}
		onpointermove={(e) => {
			e.stopPropagation();
			if (miniDown) centreOn(e);
		}}
		onpointerup={() => (miniDown = false)}
	>
		{#each graph.nodes as n (n.id)}
			<rect x={n.x} y={n.y} width={n.w} height={n.h} rx="10" class={n.type} />
		{/each}
		<rect class="view" x={shown.x} y={shown.y} width={shown.w} height={shown.h} />
	</svg>
</div>

<style>
	.canvas {
		position: relative;
		flex: 1;
		min-height: 24rem;
		overflow: hidden;
		background-color: var(--card);
		background-image: radial-gradient(
			color-mix(in srgb, var(--muted) 30%, transparent) 1px,
			transparent 1px
		);
		background-size: 20px 20px;
		box-shadow: var(--shadow);
		touch-action: none;
		user-select: none;
		cursor: grab;
	}
	.canvas:active {
		cursor: grabbing;
	}
	.layer {
		position: absolute;
		top: 0;
		left: 0;
		transform-origin: 0 0;
	}
	.edges {
		position: absolute;
		top: 0;
		left: 0;
		overflow: visible;
		pointer-events: none;
	}
	path {
		fill: none;
		stroke: color-mix(in srgb, var(--muted) 55%, transparent);
		stroke-width: 1.5;
	}
	path.back {
		stroke-dasharray: 2 6;
		stroke-opacity: 0.6;
	}
	path.loop {
		stroke: var(--coral);
		stroke-dasharray: 6 5;
		stroke-opacity: 0.85;
	}
	path.head {
		fill: color-mix(in srgb, var(--muted) 80%, transparent);
		stroke: none;
	}
	path[data-when='person'] {
		stroke: color-mix(in srgb, var(--navy) 70%, transparent);
	}
	path[data-when='schedule'] {
		stroke: var(--ember);
	}
	path.active {
		stroke: var(--ember);
		stroke-dasharray: 6 6;
		animation: flow 0.8s linear infinite;
	}
	path.lit {
		stroke: var(--amber);
		stroke-width: 3.5;
	}
	@keyframes flow {
		to {
			stroke-dashoffset: -12;
		}
	}
	text {
		fill: var(--muted);
		text-anchor: middle;
		paint-order: stroke;
		stroke: var(--card);
		stroke-width: 4px;
	}
	text.lit {
		fill: var(--amber-dark);
		font-weight: 600;
	}
	.controls {
		position: absolute;
		left: 0.75rem;
		bottom: 0.75rem;
		display: flex;
		gap: 0.3rem;
	}
	.controls button {
		font-weight: inherit;
		min-width: 2.2rem;
		height: 2.2rem;
		padding: 0 0.6rem;
		border: 1px solid var(--line);
		background: var(--card-2);
		color: var(--text);
	}
	.minimap {
		position: absolute;
		right: 0.75rem;
		bottom: 0.75rem;
		width: 11rem;
		height: 7rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--card-2);
		cursor: pointer;
	}
	.minimap rect {
		fill: color-mix(in srgb, var(--navy) 25%, transparent);
	}
	.minimap rect.actor,
	.minimap rect.lane {
		fill: color-mix(in srgb, var(--navy) 8%, transparent);
	}
	.minimap rect.trigger {
		fill: var(--coral);
	}
	.minimap rect.adapter {
		fill: var(--green);
	}
	.minimap rect.view {
		fill: color-mix(in srgb, var(--amber) 15%, transparent);
		stroke: var(--amber-dark);
		stroke-width: 8;
	}
	@media (prefers-reduced-motion: reduce) {
		path.active {
			animation: none;
		}
	}
	/* A phone: the canvas takes the screen; no minimap, the pinch and the fit button do its work. */
	@media (max-width: 760px) {
		.minimap {
			display: none;
		}
	}
</style>
