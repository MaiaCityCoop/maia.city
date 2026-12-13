<script lang="ts">
	import type { Snippet } from 'svelte';
	import { hexButtonPoints, roundedPoly } from './hex';

	/**
	 * I-365: the one hexagon button, the landing's waitlist button and the waitlist dialog's.
	 * The shape is drawn from the measured size, so its ends keep their 60 degree points at any
	 * width and only the straight middle stretches. Without `width` it fills its container.
	 */
	let {
		variant = 'primary',
		ripple = false,
		type = 'button',
		disabled = false,
		width,
		height = 54,
		inset = 0,
		onclick,
		el = $bindable(),
		children
	}: {
		variant?: 'primary' | 'secondary';
		/** A hexagon ring keeps rippling out of the button (the landing's call to action). */
		ripple?: boolean;
		type?: 'button' | 'submit';
		disabled?: boolean;
		/** A fixed width in px; left out, the button is as wide as its container. */
		width?: number;
		height?: number;
		/** How far the shape sits in from the box's edges (the landing's grid gap). */
		inset?: number;
		onclick?: () => void;
		el?: HTMLButtonElement;
		children: Snippet;
	} = $props();

	let measured = $state(0);
	const w = $derived(measured || width || 0);
	const path = $derived(w ? roundedPoly(hexButtonPoints(w, height, inset), 8) : '');
</script>

<button
	{type}
	{disabled}
	{onclick}
	class="hex {variant} text-md tracking-button"
	style="width: {width ? `${width}px` : '100%'}; height: {height}px"
	bind:this={el}
	bind:clientWidth={measured}
>
	<svg viewBox="0 0 {w || 1} {height}" aria-hidden="true">
		{#if ripple}
			<path class="ring" d={path} />
		{/if}
		<path class="fill" d={path} />
	</svg>
	<span>{@render children()}</span>
</button>

<style>
	.hex {
		position: relative;
		display: grid;
		place-items: center;
		flex: none;
		padding: 0;
		border: 0;
		background: none;
		font-family: var(--display);
		font-weight: 500;
		text-transform: uppercase;
		white-space: nowrap;
		transition: transform 0.15s;
	}
	span {
		position: relative;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.fill {
		transition:
			fill 0.15s,
			stroke 0.15s;
	}
	.primary {
		color: var(--night);
	}
	.primary .fill {
		fill: var(--glow);
		filter: drop-shadow(0 0 16px color-mix(in srgb, var(--glow) 35%, transparent));
	}
	.primary:hover:not(:disabled) .fill {
		fill: var(--glow-soft);
	}
	.secondary {
		color: var(--cream);
	}
	.secondary .fill {
		fill: transparent;
		stroke: color-mix(in srgb, var(--cream) 30%, transparent);
		stroke-width: 1.5;
	}
	.secondary:hover:not(:disabled) .fill {
		stroke: var(--cream);
	}
	.hex:hover:not(:disabled) {
		transform: scale(1.04);
	}
	.hex:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.hex:focus-visible {
		outline: none;
	}
	.hex:focus-visible .fill {
		stroke: var(--cream);
		stroke-width: 2.5;
	}
	/* A hexagon ring that keeps rippling out of the button. */
	.ring {
		fill: none;
		stroke: var(--glow);
		stroke-width: 2;
		transform-box: fill-box;
		transform-origin: center;
		animation: ripple 2.2s ease-out infinite;
	}
	@keyframes ripple {
		0% {
			opacity: 0.75;
			transform: scale(1);
		}
		70%,
		100% {
			opacity: 0;
			transform: scale(1.12, 1.5);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.ring {
			animation: none;
			opacity: 0;
		}
	}
</style>
