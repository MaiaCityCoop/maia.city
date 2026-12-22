<script lang="ts">
	// The brand's one border: a ring of dots outside a shape, never a line on it. Put it inside a
	// positioned box; it sits `gap` px outside and its dots end evenly at every corner.
	let { gap = 6, radius = Infinity }: { gap?: number; radius?: number } = $props();

	/** From one dot to the next, in px. */
	const STEP = 9;
	let w = $state(0);
	let h = $state(0);
	const r = $derived(Math.min(radius, w / 2, h / 2));
	const dots = $derived(Math.round((2 * (w + h) - 8 * r + 2 * Math.PI * r) / STEP) * STEP);
</script>

<span
	class="ring"
	aria-hidden="true"
	style:inset="{-gap}px"
	bind:clientWidth={w}
	bind:clientHeight={h}
>
	<svg>
		{#if w && h}
			<rect width={w} height={h} rx={r} pathLength={dots} />
		{/if}
	</svg>
</span>
