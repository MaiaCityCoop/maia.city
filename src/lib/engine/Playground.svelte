<script lang="ts">
	// The playground: a small world, alive. Drag to look round, and where the world has views walk
	// through it; see any branch or version of anything in it.
	import { untrack } from 'svelte';
	import type { Manifest } from '../../../api/shared';
	import Icon from '../Icon.svelte';
	import Chips from './Chips.svelte';
	import { Clock, Orbit, runs } from './clock.svelte';
	import EngineView from './EngineView.svelte';
	import { dataOf, type View, type WorldData } from './scene';
	import { Stage } from './stage';
	import Transport from './Transport.svelte';
	import Viewport from './Viewport.svelte';
	import { Viewed } from './viewed.svelte';
	import { Walk, walks } from './walk.svelte';
	import { Whole } from './whole.svelte';

	const viewed = new Viewed();
	const clock = new Clock();
	const orbit = new Orbit();
	const walk = new Walk();
	runs(clock);
	const whole = new Whole(clock);
	const m = $derived(viewed.manifest);
	const world = $derived(m && dataOf<WorldData>(m.docs[m.root]));
	const views = $derived<View[]>(world?.views ?? []);
	const walked = $derived(views.length > 0);
	/** What the hand moves: somebody in the world, or the world before them. */
	const eye = $derived(walked ? walk : orbit);
	walks(() => (walked ? walk : null));
	$effect(() => {
		if (world) clock.length = world.seconds;
	});
	// Another version of the same world is seen from where they stand.
	const root = $derived(m?.docs[m.root].id);
	$effect(() => {
		if (root && walked) untrack(() => walk.enter(views[0]));
	});

	const prepare = async (stage: Stage, manifest: Manifest) => {
		await stage.show(manifest, dataOf<WorldData>(manifest.docs[manifest.root]));
		walk.ground = stage.ground;
	};
</script>

<EngineView kind="world" heading="Worlds" {viewed} {whole}>
	{#snippet picture(manifest, tag)}
		<Viewport
			{manifest}
			{tag}
			opens={Stage.open}
			{prepare}
			orbit={eye}
			{clock}
			label={manifest.docs[manifest.root].title}
			moment={() => ({ second: clock.second, camera: eye.camera })}
		/>
	{/snippet}
	{#if walked}
		<div class="walk">
			<Chips
				label="Places to stand"
				items={views.map((v) => ({
					key: v.id,
					label: v.title,
					on: v.id === walk.at,
					pick: () => walk.enter(v)
				}))}
			/>
			<button
				type="button"
				class="control"
				aria-label={whole.on ? 'Leave fullscreen' : 'Fill the screen'}
				onclick={() => (whole.on ? whole.leave() : whole.play())}
			>
				<Icon name={whole.on ? 'shrink' : 'expand'} size={18} />
			</button>
		</div>
		<p class="hint text-sm">Drag to look round. Walk with W A S D, the arrow keys or the wheel.</p>
	{:else}
		<Transport {clock} {whole} what="the world" />
	{/if}
</EngineView>

<style>
	.walk {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
	}
	.control {
		width: 2.75rem;
		height: 2.75rem;
		display: grid;
		place-items: center;
	}
	p {
		margin: 0;
	}
</style>
