<script lang="ts" module>
	/** Whether this person asked for less motion: then nothing starts by itself. */
	export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<script lang="ts">
	// One scene of the dot engine on a canvas that fills its box. While it plays, the world moves
	// in fixed steps, whatever the screen's rate; at its end the next take starts from a new seed.
	// Before it first plays it shows the end of a take, still. Pausing keeps the picture there.
	import { untrack } from 'svelte';
	import { STEP, type Sim } from './engine';
	import { draw, palette, type Palette } from './draw';
	import { lineAt, play, type Scene } from './scenes';

	let {
		scene,
		seed,
		playing,
		line = $bindable('')
	}: { scene: Scene; seed: number; playing: boolean; line?: string } = $props();

	let canvas = $state<HTMLCanvasElement>();
	let w = $state(0);
	let h = $state(0);
	let leaving = $state(false);
	/** Seconds a finished picture stays before the next take. */
	const REST = 0.6;

	let sim: Sim | undefined;
	let colors: Palette | undefined;
	let now = 0;
	let take = 0;
	let still = false;

	function paint() {
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx || !sim || !w || !h) return;
		const dpr = Math.min(2, devicePixelRatio || 1);
		const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
		if (canvas.width !== pw || canvas.height !== ph) [canvas.width, canvas.height] = [pw, ph];
		colors ??= palette(canvas);
		draw(ctx, sim.frame(), colors, [pw, ph]);
	}
	function begin() {
		sim = scene.create(seed + take * 7919);
		now = 0;
		still = false;
		leaving = false;
	}
	function advance(seconds: number) {
		const end = scene.seconds;
		for (let left = seconds; left >= STEP && now < end; left -= STEP) sim?.step((now += STEP));
		if (now < end) return;
		now += seconds;
		leaving = now > end + REST;
		if (now < end + 2 * REST) return;
		take++;
		begin();
	}

	/** The end of a take, still, for a stage that has not played yet. */
	function poster() {
		sim = play(scene, seed, scene.seconds * 0.97);
		still = true;
	}
	// A new scene or seed: from its start when playing, else its still picture.
	$effect(() => {
		take = 0;
		if (scene && seed && untrack(() => playing)) begin();
		else poster();
		line = '';
		paint();
	});
	$effect(() => {
		if (w && h) paint();
	});
	$effect(() => {
		if (!playing) return;
		if (still) begin();
		let last = performance.now();
		let rest = 0;
		let id = requestAnimationFrame(function tick(at) {
			// a tab that was away goes on where it was, not where it would have been
			rest = Math.min(0.1, rest + (at - last) / 1000);
			last = at;
			if (rest >= STEP) {
				advance(rest);
				rest %= STEP;
				line = lineAt(scene, now);
				paint();
			}
			id = requestAnimationFrame(tick);
		});
		return () => cancelAnimationFrame(id);
	});
</script>

<span class="stage" bind:clientWidth={w} bind:clientHeight={h}>
	<canvas bind:this={canvas} class:leaving aria-hidden="true"></canvas>
</span>

<style>
	.stage {
		display: block;
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		transition: opacity 0.5s;
	}
	.leaving {
		opacity: 0;
	}
</style>
