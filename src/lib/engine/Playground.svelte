<script lang="ts">
	// One world of the Playground, alive. Drag to look round, and where the world has views walk
	// through it; see any branch or version of anything in it.
	import { untrack } from 'svelte';
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';
	import type { Manifest } from '../../../api/shared';
	import Icon from '../Icon.svelte';
	import Chips from './Chips.svelte';
	import { Clock, Orbit, runs } from './clock.svelte';
	import Daytime from './Daytime.svelte';
	import EngineView from './EngineView.svelte';
	import { lightAt } from './light';
	import { lined } from './pace';
	import { dataOf, type View, type WorldData } from './scene';
	import { Stage } from './stage';
	import Stick from './Stick.svelte';
	import Transport from './Transport.svelte';
	import Viewport from './Viewport.svelte';
	import { Viewed } from './viewed.svelte';
	import { Walk, walks } from './walk.svelte';
	import { bars } from './whole';
	import { Whole } from './whole.svelte';

	let { id, title, back }: { id: string; title: string; back: () => void } = $props();
	const viewed = new Viewed();
	$effect(() => viewed.open(id));
	const clock = new Clock();
	const orbit = new Orbit();
	const walk = new Walk();
	runs(clock);
	const whole = new Whole(clock);
	const m = $derived(viewed.manifest);
	const world = $derived(m && dataOf<WorldData>(m.docs[m.root]));
	const views = $derived<View[]>(world?.views ?? []);
	const walked = $derived(views.length > 0);
	/** The hour it is there; a world without a day has the one light it says. */
	let hour = $state(12);
	const light = $derived(lightAt(world?.day, hour));
	/** What the hand moves: somebody in the world, or the world before them. */
	const eye = $derived(walked ? walk : orbit);
	walks(() => (walked ? walk : null));
	$effect(() => {
		if (world) clock.length = world.seconds;
	});
	// Another version of the same world is seen from where they stand.
	const root = $derived(m?.docs[m.root].id);
	$effect(() => {
		if (root) hour = untrack(() => world?.day?.starts ?? 12);
		if (root && walked) untrack(() => walk.enter(views[0]));
	});

	const most = $derived(
		whole.on ? lined(world?.lines, [innerWidth.current ?? 1, innerHeight.current ?? 1]) : undefined
	);

	/** Here only the Home Screen gives the picture all of the screen. */
	const barred = bars(document.documentElement, navigator);

	const prepare = async (stage: Stage, manifest: Manifest) => {
		await stage.show(manifest, dataOf<WorldData>(manifest.docs[manifest.root]));
		walk.ground = stage.ground;
	};
</script>

<EngineView
	heading={title}
	{viewed}
	{whole}
	slim={walked}
	around={{ title, back: { to: 'playground', onclick: back } }}
>
	{#snippet picture(manifest, tag)}
		<Viewport
			{manifest}
			{tag}
			opens={Stage.open}
			{prepare}
			orbit={eye}
			{clock}
			{most}
			label={manifest.docs[manifest.root].title}
			moment={() => ({ second: clock.second, camera: eye.camera, light })}
		>
			{#if walked}
				<Stick push={(ahead, right) => walk.push(ahead, right)} />
			{/if}
		</Viewport>
	{/snippet}
	{#if walked}
		<div class="walk" class:whole={whole.on}>
			<Chips
				label="Places to stand"
				items={views.map((v) => ({
					key: v.id,
					label: v.title,
					on: v.id === walk.at,
					pick: () => walk.enter(v)
				}))}
			/>
			{#if world?.day?.slider}
				<Daytime face={world.day.slider} bind:hour />
			{/if}
			<button
				type="button"
				class="control"
				aria-label={whole.on ? 'Leave fullscreen' : 'Fill the screen'}
				onclick={() => (whole.on ? whole.leave() : whole.play())}
			>
				<Icon name={whole.on ? 'shrink' : 'expand'} size={18} />
			</button>
		</div>
		{#if !whole.on}
			<p class="text-sm">
				Drag to look round.
				<span class="keys">Walk with W A S D, the arrow keys or the wheel.</span>
				<span class="thumb">Walk with the stick at the bottom left.</span>
				{#if barred}
					For the whole screen without Safari's bars, tap Share, then Add to Home Screen, and open
					Maia City from there.
				{/if}
			</p>
		{/if}
	{:else}
		<Transport {clock} {whole} what="the world" />
	{/if}
</EngineView>

<style>
	.walk {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.walk > :global([role='group']) {
		flex: 1;
		min-width: 0;
	}
	.control {
		width: 2.75rem;
		height: 2.75rem;
		display: grid;
		place-items: center;
	}
	/* Over the picture the places are one line, however many: it moves sideways under a finger. */
	.whole :global([role='group']) {
		flex-wrap: nowrap;
		overflow-x: auto;
		scrollbar-width: none;
		border-radius: var(--radius);
	}
	.whole :global([role='group'] button) {
		flex: none;
		white-space: nowrap;
	}
	p {
		margin: 0;
	}
	.thumb {
		display: none;
	}
	@media (max-width: 30rem) {
		.walk {
			flex-wrap: wrap;
		}
	}
	@media (hover: none) and (pointer: coarse) {
		.keys {
			display: none;
		}
		.thumb {
			display: inline;
		}
	}
	@media (pointer: coarse), (max-height: 30rem) {
		.whole :global([role='group'] button:not([aria-pressed='true'])) {
			background: color-mix(in srgb, var(--paper) 82%, transparent);
		}
	}
</style>
