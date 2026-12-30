<script lang="ts">
	// The playground: a small world, alive. Drag to look round; see any branch or version of
	// anything in it.
	import type { Manifest } from '../../../api/shared';
	import { Clock, Orbit, runs } from './clock.svelte';
	import EngineView from './EngineView.svelte';
	import { dataOf, type WorldData } from './scene';
	import { Stage } from './stage';
	import Transport from './Transport.svelte';
	import Viewport from './Viewport.svelte';
	import { Viewed } from './viewed.svelte';
	import { Whole } from './whole.svelte';

	const viewed = new Viewed();
	const clock = new Clock();
	const orbit = new Orbit();
	runs(clock);
	const whole = new Whole(clock);
	const m = $derived(viewed.manifest);
	const world = $derived(m && dataOf<WorldData>(m.docs[m.root]));
	$effect(() => {
		if (world) clock.length = world.seconds;
	});

	const prepare = (stage: Stage, manifest: Manifest) =>
		stage.show(manifest, dataOf<WorldData>(manifest.docs[manifest.root]));
</script>

<EngineView kind="world" heading="Worlds" {viewed} {whole}>
	{#snippet picture(manifest, tag)}
		<Viewport
			{manifest}
			{tag}
			opens={Stage.open}
			{prepare}
			{orbit}
			{clock}
			label={manifest.docs[manifest.root].title}
			moment={() => ({ second: clock.second, camera: orbit.camera })}
		/>
	{/snippet}
	<Transport {clock} {whole} what="the world" />
</EngineView>
