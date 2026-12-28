<script lang="ts">
	// The timeline viewer: a film played live from the world it was shot in. Two versions of it
	// run beside each other on one clock.
	import type { Link, Manifest } from '../../../api/shared';
	import AsideNav from '../shell/AsideNav.svelte';
	import { Clock, runs } from './clock.svelte';
	import EngineView from './EngineView.svelte';
	import { lengthOf, momentAt, type Shot, startsOf } from './film';
	import { dataOf, linked, type WorldData } from './scene';
	import type { Stage } from './stage';
	import Transport from './Transport.svelte';
	import Viewport from './Viewport.svelte';
	import { Viewed } from './viewed.svelte';

	const viewed = new Viewed();
	const clock = new Clock();
	runs(clock);
	const filmOf = (m: Manifest) => dataOf<{ world: Link; shots: Shot[] }>(m.docs[m.root]);
	const shots = $derived(viewed.manifest ? filmOf(viewed.manifest).shots : []);
	const beside = $derived(viewed.beside ? filmOf(viewed.beside).shots : []);
	const starts = $derived(startsOf(shots));
	const now = $derived(momentAt(shots, clock.second));
	$effect(() => {
		clock.length = Math.max(lengthOf(shots), lengthOf(beside), 0.1);
	});
	const prepare = (stage: Stage, m: Manifest) =>
		stage.show(m, dataOf<WorldData>(linked(m, filmOf(m).world)));
	function moment(m: Manifest) {
		const { world, camera } = momentAt(filmOf(m).shots, clock.second);
		return { second: world, camera };
	}
</script>

<EngineView kind="timeline" heading="Films" {viewed}>
	{#snippet picture(manifest, tag)}
		<Viewport
			{manifest}
			{tag}
			{prepare}
			label={manifest.docs[manifest.root].title}
			moment={() => moment(manifest)}
		/>
	{/snippet}
	{#snippet aside()}
		<AsideNav
			heading="Shots"
			items={shots.map((s, i) => ({
				key: s.id,
				label: `${i + 1}. ${s.title}`,
				on: i === now.index,
				pick: () => clock.go(starts[i])
			}))}
		/>
	{/snippet}
	<Transport {clock} what="the film" />
	<div class="strip" role="group" aria-label="Shots by length">
		{#each shots as s, i (s.id)}
			<button
				type="button"
				class="shot radius-sm text-xs"
				class:on={i === now.index}
				style:flex-grow={s.seconds}
				aria-pressed={i === now.index}
				onclick={() => clock.go(starts[i])}
			>
				<strong>{s.title}</strong>
				<span>{s.seconds} s</span>
			</button>
		{/each}
	</div>
</EngineView>

<style>
	.strip {
		display: flex;
		gap: var(--space-1);
		overflow-x: auto;
	}
	.shot {
		flex-basis: 6rem;
		display: grid;
		align-content: space-between;
		gap: var(--space-1);
		padding: var(--space-2);
		background: var(--sand);
	}
	.shot.on {
		background: var(--ink);
		color: var(--paper);
	}
</style>
