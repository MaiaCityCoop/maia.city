<script lang="ts">
	// The playground: a small world, alive. Drag to look round, change its light and its game, and
	// see any branch of anything in it without changing it for anyone else.
	import type { Manifest } from '../../../api/shared';
	import { Clock, Orbit, runs } from './clock.svelte';
	import Dials, { type DialRow } from './Dials.svelte';
	import EngineView from './EngineView.svelte';
	import { dataOf, linked, type ProgramData, type WorldData } from './scene';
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

	const SUN: Omit<DialRow, 'value'>[] = [
		{ path: 'sun.height', label: 'Height of the sun', min: 5, max: 85, step: 1 },
		{ path: 'sun.turn', label: 'Where it stands', min: 0, max: 360, step: 1 },
		{ path: 'sun.strength', label: 'Strength', min: 0, max: 8, step: 0.1 },
		{ path: 'sun.warmth', label: 'Warmth', min: 0, max: 1, step: 0.05 }
	];
	const light = $derived(
		SUN.map((r) => ({ ...r, value: world?.sun[r.path.slice(4) as keyof WorldData['sun']] ?? 0 }))
	);
	/** The settings of everything that happens here, where the world keeps its own. */
	const steps = $derived(
		(m && world ? world.steps : []).map((step) => {
			const program = linked(m!, step.program);
			const dials = Object.entries(dataOf<ProgramData>(program).params ?? {});
			const row = ([name, d]: (typeof dials)[number]): DialRow => ({
				...d,
				path: `steps.${step.id}.params.${name}`,
				value: step.params[name] ?? d.value
			});
			return { id: step.id, title: program.title, rows: dials.map(row) };
		})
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
		{#if viewed.root && world}
			<Dials {viewed} id={viewed.root} heading="Light" rows={light} />
			{#each steps as s (s.id)}
				<Dials {viewed} id={viewed.root} heading={s.title} rows={s.rows} />
			{/each}
		{/if}
	{/snippet}
	<Transport {clock} what="the world" />
</EngineView>
