<script lang="ts">
	import '@fontsource-variable/bricolage-grotesque';
	import '@fontsource-variable/unbounded';
	import '@fontsource/ibm-plex-mono/400.css';
	import '@fontsource/ibm-plex-mono/500.css';
	import { chrome } from './chrome.svelte';
	import HexButton from './HexButton.svelte';
	import LandingLinks from './LandingLinks.svelte';
	import { R, ROW, COL, GAP, tilePath, social } from './landing-socials';
	import sceneUrl from './assets/dawn-scene.svg?url';

	let { onJoin, onSignIn }: { onJoin: () => void; onSignIn: () => void } = $props();

	/** I-102: the scene is fetched as a file, not built into the JavaScript (G-129), and still
	 *  drawn inline, so its words keep the page's fonts and its animations run.
	 *  no error state: the scene is decoration; without it the page still reads and works.
	 *  no loading state: the scene fades in when it arrives (.sky.shown). */
	let scene = $state('');
	fetch(sceneUrl)
		.then((r) => (r.ok ? r.text() : ''))
		.then(
			(t) => (scene = t),
			() => {}
		);

	const mod2 = (n: number) => ((n % 2) + 2) % 2;
	/** The button: the cells two columns left and right of centre, joined into one long tile. */
	const CTA_W = 8 * R;

	let landing = $state<HTMLElement>();
	let gridEl = $state<HTMLElement>();
	let ctaEl = $state<HTMLButtonElement>();
	let socialEl = $state<HTMLElement>();
	let gridW = $state(1440);
	let gridH = $state(450);
	/** The button's centre, in the grid layer's coordinates. */
	let origin = $state({ x: 720, y: 300 });
	/** How far the socials move to sit on grid cells. */
	let snap = $state({ x: 0, y: 0 });

	const hexes = $derived.by(() => {
		const out: { x: number; y: number }[] = [];
		const c0 = Math.floor(-origin.x / COL) - 1;
		const c1 = Math.ceil((gridW - origin.x) / COL) + 1;
		const r0 = Math.floor(-origin.y / ROW) - 1;
		const r1 = Math.ceil((gridH - origin.y) / ROW) + 1;
		for (let c = c0; c <= c1; c++) {
			for (let row = r0; row <= r1; row++) {
				out.push({ x: c * COL, y: row * ROW + (mod2(c) * ROW) / 2 });
			}
		}
		return out;
	});

	function align() {
		if (!gridEl || !ctaEl) return;
		const g = gridEl.getBoundingClientRect();
		const b = ctaEl.getBoundingClientRect();
		const cx = b.left + b.width / 2;
		const cy = b.top + b.height / 2;
		origin = { x: cx - g.left, y: cy - g.top };
		if (!socialEl) return;
		const n = socialEl.getBoundingClientRect();
		const left = n.left - snap.x; // where the socials sit before snapping
		const top = n.top - snap.y;
		// The anchor: the centre of the middle column's base cell.
		const ax = left + social.anchor.x;
		const ay = top + social.anchor.y;
		const wide = !matchMedia('(max-width: 1000px)').matches;
		// Wide: snap towards the centre so it never pokes past the page margin, base on the
		// button's row. Narrow: the nearest even column and row.
		const half = (ax - cx) / COL / 2;
		const col0 = 2 * (wide ? Math.floor(half) : Math.round(half));
		const row = wide ? 0 : Math.round((ay - cy) / ROW);
		snap = { x: cx + col0 * COL - ax, y: cy + row * ROW - ay };
	}

	$effect(() => {
		if (!landing) return;
		const ro = new ResizeObserver(() => requestAnimationFrame(align));
		ro.observe(landing);
		document.fonts?.ready.then(() => requestAnimationFrame(align));
		return () => ro.disconnect();
	});

	$effect(() => {
		chrome.footer = false;
		return () => {
			chrome.footer = true;
		};
	});
</script>

<svelte:head>
	<meta
		name="description"
		content="Maia City is the world’s first civilization-scale builder game, where you own the future. One solarpunk city at a time: first in game, then for real."
	/>
	<meta
		name="theme-color"
		content={getComputedStyle(document.documentElement).getPropertyValue('--night').trim()}
	/>
</svelte:head>

<main class="landing" bind:this={landing}>
	<div class="sky" class:shown={scene}>
		<!-- Static, trusted asset: the approved Dawn scene (night city, singularity, solarpunk city). -->
		{@html scene}
	</div>
	<p class="worlds text-xs" aria-hidden="true">
		<span>You work to survive.</span><span>Robots work. We own them.</span>
	</p>

	<div
		class="hexgrid"
		aria-hidden="true"
		bind:this={gridEl}
		bind:clientWidth={gridW}
		bind:clientHeight={gridH}
	>
		<svg>
			<defs><path id="maia-hex" d={tilePath} /></defs>
			<g transform="translate({origin.x} {origin.y})">
				{#each hexes as h (`${h.x} ${h.y}`)}
					<use href="#maia-hex" x={h.x} y={h.y} />
				{/each}
			</g>
		</svg>
	</div>

	<div class="ground">
		<div class="spread">
			<h1 class="text-display tracking-tight">
				We build the world<br /><span>after the<br />singularity.</span>
			</h1>
			<div class="rule" aria-hidden="true"></div>
			<div class="pitch">
				<p class="lead text-2xl tracking-tight">
					One solarpunk city at a time.<br /><span>First in game, then for real.</span>
				</p>
				<p class="sub text-sm">
					Maia City is the world’s first civilization-scale builder game, where you own the future
					and get paid living in a food forest city.
				</p>
			</div>
		</div>

		<div class="actions">
			<LandingLinks {onSignIn} {snap} bind:socialEl />
			<HexButton ripple width={CTA_W} height={ROW} inset={GAP} onclick={onJoin} bind:el={ctaEl}>
				Join the waitlist
			</HexButton>
		</div>
	</div>
</main>

<style>
	.landing {
		--gold: var(--glow);
		--sunflower: #f39a1e;
		--ground: var(--night);
		position: relative;
		height: 100svh;
		min-height: 780px;
		overflow: hidden;
		background: var(--ground);
		color: var(--cream);
		font-family: var(--grotesque);
	}
	.sky {
		position: absolute;
		inset: 0;
		opacity: 0;
		transition: opacity 0.4s ease-out;
	}
	.sky.shown {
		opacity: 1;
	}
	.sky :global(.dawn-scene) {
		display: block;
		width: 100%;
		height: 100%;
	}

	/* Under the horizon: a faint hexagon grid that lights up brand yellow on hover, then fades. */
	.hexgrid {
		position: absolute;
		left: 0;
		top: calc(50% + 2px);
		width: 100%;
		height: calc(50% - 2px);
		-webkit-mask-image: linear-gradient(180deg, transparent, black 90px);
		mask-image: linear-gradient(180deg, transparent, black 90px);
	}
	.hexgrid svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	.hexgrid use {
		fill: transparent;
		stroke: color-mix(in srgb, var(--cream) 7%, transparent);
		stroke-width: 1;
		transition:
			fill 1.6s ease-out,
			stroke 1.6s ease-out;
	}
	.hexgrid use:hover {
		fill: color-mix(in srgb, var(--glow) 90%, transparent);
		stroke: var(--glow);
		stroke-width: 1.5;
		transition: none;
	}

	/* The scene is drawn on a 1440 x 900 plan, centred and scaled to cover: the horizon and the
	   singularity always sit at 50% of the hero, and the words start just under its label. */
	.ground {
		--k: max(calc(100vw / 1440), calc(max(100svh, 780px) / 900));
		position: absolute;
		left: 56px;
		right: 56px;
		top: calc(50% + 110 * var(--k));
		bottom: 34px;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		pointer-events: none;
	}
	.ground :global(:is(a, button)) {
		pointer-events: auto;
	}
	.spread {
		flex: 1;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
		column-gap: 40px;
	}
	h1 {
		margin: 0;
		align-self: center;
		text-align: right;
		font-family: inherit;
		color: var(--cream);
		font-weight: 800;
		line-height: 0.95;
	}
	h1 span,
	.lead span {
		color: var(--gold);
	}
	.rule {
		background: linear-gradient(
			180deg,
			var(--sunflower),
			color-mix(in srgb, var(--cream) 22%, transparent) 40%,
			color-mix(in srgb, var(--cream) 22%, transparent)
		);
	}
	.pitch {
		align-self: center;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.lead {
		margin: 0;
		font-weight: 700;
		line-height: 1.08;
	}
	.sub {
		margin: 0;
		max-width: 470px;
		font-family: var(--mono);
		line-height: 1.65;
		opacity: 0.72;
	}

	.actions {
		position: relative;
		display: flex;
		justify-content: center;
		align-items: center;
		padding-top: 26px;
	}
	.worlds {
		display: none;
	}
	/* Phones and narrow windows: the scene on top, the words below it, scrolling. */
	@media (max-width: 1000px) {
		.landing {
			height: auto;
			min-height: 100svh;
			display: flex;
			flex-direction: column;
		}
		/* The whole scene at full width, both worlds in view, cropped from the top of the sky
		   (y 0) to under the singularity's label (y 580) of the 1440 x 900 plan. */
		.sky {
			position: relative;
			inset: auto;
			aspect-ratio: 1440 / 580;
			overflow: hidden;
		}
		.sky :global(.dawn-scene) {
			height: auto;
			aspect-ratio: 1440 / 900;
		}
		/* The horizon sits at y 450 of the plan, 450 below the crop's top edge. */
		.hexgrid {
			top: calc(100vw * 450 / 1440 + 2px);
			height: auto;
			bottom: 0;
		}
		.ground {
			position: relative;
			inset: auto;
			flex: 1;
			justify-content: center;
			padding: 28px 24px 32px;
			gap: 36px;
		}
		.spread {
			flex: none;
			grid-template-columns: 1fr;
			row-gap: 22px;
			text-align: center;
		}
		h1 {
			text-align: center;
		}
		.rule {
			display: none;
		}
		.sub {
			margin: 0 auto;
		}
		.actions {
			flex-direction: column;
			gap: 22px;
			padding-top: 0;
		}
	}
	@media (max-width: 560px) {
		.sky :global(text[font-family^='Unbounded']) {
			display: none;
		}
		/* The scene's two lines, in the free sky above the skyline (I-364): readable HTML text
		   instead of the scaled-down SVG captions, in the scene's own colours. */
		.worlds {
			position: absolute;
			top: 0;
			left: 0;
			right: 0;
			display: flex;
			justify-content: space-between;
			gap: 16px;
			margin: 0;
			padding: 10px 16px 0;
			font-family: var(--display);
			line-height: 1.4;
			text-transform: uppercase;
			pointer-events: none;
		}
		.worlds span {
			max-width: 12em;
			text-wrap: balance;
			color: var(--cream);
		}
		.worlds span:last-child {
			text-align: right;
			color: var(--ground);
		}
	}
</style>
