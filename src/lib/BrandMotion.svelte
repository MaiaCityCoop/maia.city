<script lang="ts">
	// Brand motion: short scenes played by our dots, live. The dots are people seen from above who
	// each follow a few simple rules (src/lib/motion); every take starts from another seed, so none
	// repeats. The subtitles are the lines a brand voice will read later (scenes.ts holds them).
	import Button from './brand/Button.svelte';
	import Card from './brand/Card.svelte';
	import Icon from './Icon.svelte';
	import Stage, { calm } from './motion/Stage.svelte';
	import { SCENES, type Scene } from './motion/scenes';

	const anySeed = () => 1 + Math.floor(Math.random() * 1e6);
	let scene = $state.raw<Scene>(SCENES[0]!);
	let seed = $state(anySeed());
	let playing = $state(!calm());
	let line = $state('');
	/** The small stage under the pointer or the focus; it plays, the others stand still. */
	let over = $state('');
	let top = $state<HTMLElement>();

	function show(next: Scene) {
		scene = next;
		seed = anySeed();
		playing = true;
	}
	function surprise() {
		const others = SCENES.filter((s) => s !== scene);
		show(others[Math.floor(Math.random() * others.length)]!);
	}
	function pick(next: Scene) {
		show(next);
		top?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
	}
</script>

<div class="scenes">
	<section class="now" bind:this={top} aria-label="Playing: {scene.title}">
		<div class="screen radius">
			<Stage {scene} {seed} {playing} bind:line />
			{#if line}
				<p class="line text-xl">{line}</p>
			{/if}
		</div>
		<div class="about">
			<div class="words">
				<h2>{scene.title}</h2>
				<p>{scene.idea} <span class="hint">{scene.seconds} seconds.</span></p>
			</div>
			<div class="acts">
				<Button onclick={() => (playing = !playing)}>
					<Icon name={playing ? 'pause' : 'play'} size={16} />
					{playing ? 'Pause' : 'Play'}
				</Button>
				<Button onclick={() => show(scene)}>Another take</Button>
				<Button variant="primary" onclick={surprise}>Surprise me</Button>
			</div>
		</div>
	</section>

	<div class="ideas">
		{#each SCENES as s, i (s.id)}
			<Card
				as="button"
				class="idea"
				aria-pressed={s === scene}
				onclick={() => pick(s)}
				onpointerenter={() => (over = s.id)}
				onpointerleave={() => (over = '')}
				onfocus={() => (over = s.id)}
				onblur={() => (over = '')}
			>
				<span class="small radius-sm">
					<Stage scene={s} seed={i + 11} playing={over === s.id && !calm()} />
				</span>
				<span class="name text-lg">{s.title}</span>
			</Card>
		{/each}
	</div>
</div>

<style>
	.scenes {
		display: grid;
		gap: var(--space-6);
	}
	.now {
		display: grid;
		gap: var(--space-4);
		scroll-margin-top: 5rem;
	}
	.screen {
		position: relative;
		width: min(100%, calc((100dvh - 17rem) * 16 / 9));
		min-width: min(100%, 30rem);
		margin-inline: auto;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		background: var(--paper);
	}
	.line {
		position: absolute;
		inset: auto 0 5%;
		width: fit-content;
		max-width: 86%;
		margin: 0 auto;
		padding: var(--space-2) var(--space-5);
		box-sizing: border-box;
		border-radius: var(--radius-field);
		background: color-mix(in srgb, var(--paper) 88%, transparent);
		font-family: var(--heading);
		font-weight: 600;
		line-height: 1.25;
		text-align: center;
		text-wrap: balance;
	}
	.about {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3) var(--space-6);
	}
	.words {
		flex: 1 1 22rem;
	}
	h2,
	.words p {
		margin: 0;
	}
	h2 {
		margin-bottom: var(--space-1);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.ideas {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(22rem, 100%), 1fr));
		gap: var(--card-gap);
		padding: 8px;
	}
	.ideas :global(.idea) {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-3) var(--space-4);
	}
	.ideas :global(.idea[aria-pressed='true']) {
		--ring: var(--leaf);
		--ring-dot: 4px;
	}
	.small {
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		background: var(--ground);
	}
	.name {
		padding-inline: var(--space-2);
		font-family: var(--heading);
		font-weight: 600;
	}
	/* A small screen: the words stand under the picture, not on it. */
	@media (max-width: 700px) {
		.now {
			padding-top: 0;
		}
		.screen {
			overflow: visible;
			margin-bottom: 4rem;
		}
		.ideas {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.line {
			inset: calc(100% + var(--space-2)) 0 auto;
			max-width: 100%;
			padding: 0;
			background: none;
		}
	}
</style>
