<script lang="ts">
	// The timeline viewer: a film played live from the world it was shot in. Two versions of it
	// run beside each other on one clock.
	import type { Manifest } from '../../../api/shared';
	import { Clock, runs } from './clock.svelte';
	import EngineView from './EngineView.svelte';
	import { type FilmData, momentAt } from './film';
	import { lengthOf } from './places';
	import Lanes from './Lanes.svelte';
	import { dataOf, lightsOf, linked, type WorldData } from './scene';
	import Says from './Says.svelte';
	import { Sounding } from './sounding.svelte';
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
	const filmOf = (m: Manifest) => dataOf<FilmData>(m.docs[m.root]);
	const shots = $derived(viewed.manifest ? filmOf(viewed.manifest).shots : []);
	const beside = $derived(viewed.beside ? filmOf(viewed.beside).shots : []);
	const sound = new Sounding(clock, () => ({
		key: viewed.manifest?.hash,
		film: viewed.manifest && filmOf(viewed.manifest)
	}));
	$effect(() => {
		clock.length = Math.max(lengthOf(shots), lengthOf(beside), 0.1);
	});
	const prepare = (stage: Stage, m: Manifest) =>
		stage.show(m, dataOf<WorldData>(linked(m, filmOf(m).world)));
	function moment(m: Manifest) {
		const { world, camera, light } = momentAt(filmOf(m), clock.second);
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
			<Says {manifest} film={filmOf(manifest)} second={clock.second} />
		</Viewport>
	{/snippet}
	<Transport {clock} {whole} {sound} what="the film" />
	{#if sound.error && !whole.on}
		<p class="error" role="alert">{sound.error}</p>
	{/if}
	{#if !whole.on && viewed.manifest}
		{@const film = filmOf(viewed.manifest)}
		<Lanes {film} {clock} lights={lightsOf(viewed.manifest, film.world)} />
	{/if}
</EngineView>
