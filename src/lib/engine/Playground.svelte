<script lang="ts">
	// The playground: a small world, alive. Drag to look round; see any branch or version of
	// anything in it, and what its light and its game are set to.
	import type { Manifest } from '../../../api/shared';
	import { Clock, Orbit, runs } from './clock.svelte';
	import AsideMeta from '../shell/AsideMeta.svelte';
	import EngineView from './EngineView.svelte';
	import { dataOf, linked, settingRows, type WorldData } from './scene';
	import type { Stage } from './stage';
	import Transport from './Transport.svelte';
	import Viewport from './Viewport.svelte';
	import { Viewed } from './viewed.svelte';

	const viewed = new Viewed();
	const clock = new Clock();
	const orbit = new Orbit();
	runs(clock);
	const m = $derived(viewed.manifest);
	const world = $derived(m && dataOf<WorldData>(m.docs[m.root]));
	$effect(() => {
		if (world) clock.length = world.seconds;
	});

	const light = $derived(
		world
			? [
					{ label: 'Height of the sun', value: `${world.sun.height}°` },
					{ label: 'Where it stands', value: `${world.sun.turn}°` },
					{ label: 'Strength', value: world.sun.strength },
					{ label: 'Warmth', value: world.sun.warmth },
					{ label: 'Sky', value: world.sky.strength }
				]
			: []
	);
	const prepare = (stage: Stage, manifest: Manifest) =>
		stage.show(manifest, dataOf<WorldData>(manifest.docs[manifest.root]));
</script>

<EngineView kind="world" heading="Worlds" {viewed}>
	{#snippet picture(manifest, tag)}
		<Viewport
			{manifest}
			{tag}
			{prepare}
			{orbit}
			label={manifest.docs[manifest.root].title}
			moment={() => ({ second: clock.second, camera: orbit.camera })}
		/>
	{/snippet}
	{#snippet aside()}
		{#if m && world}
			<AsideMeta heading="Light" rows={light} />
			{#each world.steps as step (step.id)}
				{@const program = linked(m, step.program)}
				<AsideMeta heading={program.title} rows={settingRows(program, step.params)} />
			{/each}
		{/if}
	{/snippet}
	<Transport {clock} what="the world" />
</EngineView>
