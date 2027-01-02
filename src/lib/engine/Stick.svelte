<script lang="ts">
	// A stick under a thumb, for who has no keys: it walks where it is pushed. Only a screen that is
	// touched shows it.
	let { push }: { push: (ahead: number, right: number) => void } = $props();

	/** Where its knob is, from -1 to 1. */
	let at = $state<readonly [number, number] | null>(null);

	function pushes(node: HTMLElement) {
		let held: number | null = null;
		const to = (e: PointerEvent) => {
			const box = node.getBoundingClientRect();
			const half = box.width / 2;
			const [x, y] = [(e.clientX - box.x) / half - 1, (e.clientY - box.y) / half - 1];
			const far = Math.max(1, Math.hypot(x, y));
			at = [x / far, y / far];
			push(-at[1], at[0]);
		};
		const down = (e: PointerEvent) => {
			if (held !== null) return;
			held = e.pointerId;
			node.setPointerCapture(held);
			to(e);
		};
		const move = (e: PointerEvent) => e.pointerId === held && to(e);
		const up = (e: PointerEvent) => {
			if (e.pointerId !== held) return;
			[held, at] = [null, null];
			push(0, 0);
		};
		node.addEventListener('pointerdown', down);
		node.addEventListener('pointermove', move);
		node.addEventListener('lostpointercapture', up);
		return () => {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointermove', move);
			node.removeEventListener('lostpointercapture', up);
			push(0, 0);
		};
	}
</script>

<div class="stick" aria-hidden="true" {@attach pushes}>
	<i style:translate="{(at?.[0] ?? 0) * 60}% {(at?.[1] ?? 0) * 60}%"></i>
</div>

<style>
	.stick {
		position: absolute;
		left: max(var(--space-4), env(safe-area-inset-left));
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
		width: 6.5rem;
		height: 6.5rem;
		display: none;
		place-items: center;
		border-radius: 50%;
		border: 1px solid color-mix(in srgb, var(--paper) 70%, transparent);
		background: color-mix(in srgb, var(--ink) 28%, transparent);
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	i {
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		background: color-mix(in srgb, var(--paper) 88%, transparent);
	}
	@media (hover: none) and (pointer: coarse) {
		.stick {
			display: grid;
		}
	}
</style>
