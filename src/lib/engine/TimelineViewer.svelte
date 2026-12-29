<script lang="ts">
	// The timeline viewer: a film played live from the world it was shot in. Two versions of it
	// run beside each other on one clock.
	import type { Link, Manifest } from '../../../api/shared';
	import { Clock, runs } from './clock.svelte';
	import EngineView from './EngineView.svelte';
	import { lengthOf, momentAt, type Shot, startsOf, type Voices } from './film';
	import Lines from './Lines.svelte';
	import { dataOf, linked, type WorldData } from './scene';
	import type { Stage } from './stage';
	import Transport from './Transport.svelte';
	import Viewport from './Viewport.svelte';
	import { Viewed } from './viewed.svelte';
	import { Whole } from './whole.svelte';

	/** The most a film is drawn in. A smaller screen gets what it can show: more only costs time. */
	const FULL = [1920, 1080] as const;
	const viewed = new Viewed();
	const clock = new Clock();
	runs(clock);
	const whole = new Whole(clock);
	const filmOf = (m: Manifest) =>
		dataOf<{ world: Link; shots: Shot[]; voices?: Voices }>(m.docs[m.root]);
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
		const { world, camera, light } = momentAt(filmOf(m).shots, clock.second);
		return { second: world, camera, light };
	}
</script>

<EngineView kind="timeline" heading="Films" {viewed} {whole}>
	{#snippet picture(manifest, tag)}
		<Viewport
			{manifest}
			{tag}
			{prepare}
			{clock}
			most={FULL}
			label={manifest.docs[manifest.root].title}
			moment={() => moment(manifest)}
		>
			{@const film = filmOf(manifest)}
			<Lines line={momentAt(film.shots, clock.second).line} voices={film.voices} />
		</Viewport>
	{/snippet}
	<Transport {clock} {whole} what="the film" />
	{#if !whole.on}
		<div class="strip" role="group" aria-label="Shots by length">
			{#each shots as s, i (s.id)}
				<button
					type="button"
					class="shot radius-sm text-xs"
					class:on={i === now.index}
					style:flex-grow={s.seconds}
					title={`${s.title}, ${s.seconds} s`}
					aria-pressed={i === now.index}
					onclick={() => clock.go(starts[i])}
				>
					{i + 1}<span class="name">. {s.title}</span>
				</button>
			{/each}
		</div>
	{/if}
</EngineView>

<style>
	.strip {
		display: flex;
		gap: var(--space-1);
		overflow-x: auto;
	}
	.shot {
		flex: 1 1 0;
		min-width: 2.2rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: left;
		padding: 0.35rem 0.6rem;
		background: var(--sand);
	}
	/* Too many shots for their names: each is its number, and all of them fit. */
	@media (max-width: 700px) {
		.shot {
			min-width: 0;
			padding-inline: 0;
			text-align: center;
			text-overflow: clip;
		}
		.name {
			display: none;
		}
	}
	.shot.on {
		background: var(--ink);
		color: var(--paper);
	}
</style>
