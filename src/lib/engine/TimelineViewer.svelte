<script lang="ts">
	// One film, played live from the world it was shot in. Two versions of it run beside each other
	// on one clock.
	import type { Manifest } from '../../../api/shared';
	import { Clock, runs } from './clock.svelte';
	import Clips from './Clips.svelte';
	import Cover from './Cover.svelte';
	import { Halves } from './cover';
	import { Cuts } from './cuts.svelte';
	import EngineView from './EngineView.svelte';
	import { type FilmData, momentAt, drawsOver } from './film';
	import { hand, space } from './hand';
	import Lanes from './Lanes.svelte';
	import type { VideoClip } from './clips';
	import { Filling } from './native.svelte';
	import { clipOf, Paper } from './paper';
	import Save from './Save.svelte';
	import { Saving } from './saving.svelte';
	import { dataOf } from './scene';
	import Over from './Over.svelte';
	import Says from './Says.svelte';
	import { Sounding } from './sounding.svelte';
	import { inShape } from './shape';
	import { opensFor, put, type Shows } from './shows';
	import Transport from './Transport.svelte';
	import Viewport from './Viewport.svelte';
	import { Viewed } from './viewed.svelte';
	import { Whole } from './whole.svelte';

	/** The most a film is drawn in. A smaller screen gets what it can show: more only costs time. */
	const FULL = [1920, 1080] as const;
	let { id, title, back }: { id: string; title: string; back: () => void } = $props();
	const viewed = new Viewed();
	$effect(() => viewed.open(id));
	const clock = new Clock();
	runs(clock);
	const filmOf = (m: Manifest) => dataOf<FilmData>(m.docs[m.root]);
	const shape = $derived(viewed.manifest ? (filmOf(viewed.manifest).shape ?? '16:9') : '16:9');
	const filling = new Filling(clock, () => shape);
	const whole = new Whole(clock, filling);
	const saving = new Saving(clock);
	const moves = hand(clock);
	const keys = space(clock);
	const cuts = new Cuts();
	$effect(() => () => cuts.close());
	const cut = $derived(cuts.of(viewed.manifest));
	const beside = $derived(cuts.of(viewed.beside));
	const sound = new Sounding(clock, () => ({
		key: cut && viewed.manifest?.hash,
		cues: cut?.cues ?? [],
		seconds: cut?.seconds ?? 0
	}));
	$effect(() => {
		clock.length = Math.max(cut?.seconds ?? 0, beside?.seconds ?? 0, 0.1);
	});
	/** A film with a cover begins when somebody plays it. */
	let met: string | undefined;
	const coverOf = (m: Manifest) =>
		clock.second === 0 && !clock.playing ? filmOf(m).cover : undefined;
	/** Where the world stands while a clip hides it: the GPU has better things to do. */
	const hidden = new Map<string, number>();
	const covers = { here: new Halves<HTMLCanvasElement>(), there: new Halves<HTMLCanvasElement>() };
	const halvesOf = (m: Manifest) => (m === viewed.beside ? covers.there : covers.here);
	/** What a drawn film is on, and how often a video that lies in it changed while it stood. */
	const papers = new Map<string, Paper>();
	/** The video in view: paper that is new gets it too. */
	const lying = new Map<string, HTMLVideoElement | undefined>();
	const lay = (hash: string) => {
		const [paper, video] = [papers.get(hash), lying.get(hash)];
		if (paper) paper.clip = video ? () => clipOf(video) : null;
		return !!paper;
	};
	let again = 0;
	/** A video over the world hides it; in a drawn film it is a part of the drawing. */
	const covered = (m: Manifest, clip?: VideoClip, video?: HTMLVideoElement) => {
		lying.set(m.hash, video);
		const drawn = lay(m.hash);
		if (drawn) return false;
		if (clip) hidden.set(m.hash, clip.at);
		else hidden.delete(m.hash);
		return true;
	};
	const momentOf = (m: Manifest) => {
		const cut = cuts.of(m);
		const cover = coverOf(m);
		if (!cut) return null;
		return cover
			? halvesOf(m).next(cover, m.hash)
			: { ...momentAt(filmOf(m), cut, hidden.get(m.hash) ?? clock.second), again };
	};
	const prepare = async (on: Shows, m: Manifest) => {
		if (filmOf(m).cover && met !== m.root) {
			clock.playing = false;
			// It has run a picture or two before anything was here.
			clock.go(0);
		}
		met = m.root;
		const cut = cuts.take(m);
		await put(on, m, filmOf(m), cut);
		if (on instanceof Paper) papers.set(m.hash, on);
		lay(m.hash);
		halvesOf(m).forget();
	};
</script>

<svelte:window onkeydown={keys.onkeydown} onpointerdown={keys.onpointerdown} />

<EngineView
	heading={title}
	{shape}
	{viewed}
	{whole}
	around={{ title, back: { to: 'timelines', onclick: back } }}
>
	{#snippet picture(manifest, tag)}
		{@const mine = filling.can && !viewed.beside ? filling : undefined}
		<Viewport
			{manifest}
			{tag}
			opens={opensFor(filmOf(manifest))}
			{prepare}
			{clock}
			hand={moves}
			most={inShape(FULL, shape)}
			exact={mine?.size}
			drawn={(canvas, shown) => {
				halvesOf(manifest).drawn(canvas, shown);
				mine?.drawn(canvas);
			}}
			label={manifest.docs[manifest.root].title}
			moment={() => momentOf(manifest)}
		>
			{@const cut = cuts.of(manifest)}
			{@const cover = coverOf(manifest)}
			{#if mine}
				<!-- Seen only when it fills the screen: here the page shows the film itself. -->
				<video class="filling" muted playsinline aria-hidden="true" {@attach mine.holds}></video>
			{/if}
			{#if cut && cover}
				{#if !cover.scene}
					<Cover {cover} halves={halvesOf(manifest)} />
				{/if}
			{:else if cut}
				<Clips
					clips={cut.clips}
					second={clock.second}
					playing={clock.playing}
					watch={clock.clips}
					under={!filmOf(manifest).world}
					moved={() => again++}
					waits={(video, is) => clock.wait(video, is)}
					covers={(clip, video) => {
						if (covered(manifest, clip, video)) mine?.covered(clip, video);
					}}
				/>
				{#if drawsOver(filmOf(manifest))}
					<Over
						{manifest}
						film={filmOf(manifest)}
						rows={cut.rows}
						second={clock.second}
						exact={mine?.size}
						inked={mine && ((canvas) => mine.inked(canvas))}
					/>
				{/if}
				<Says
					{manifest}
					film={filmOf(manifest)}
					words={cut.words}
					second={clock.second}
					world={cut.at(clock.second).second}
					tells={mine && ((says) => mine.said(says))}
				/>
			{/if}
		</Viewport>
	{/snippet}
	<Transport {clock} {whole} {sound} what="the film" />
	{#if sound.error && !whole.on}
		<p class="error" role="alert">{sound.error}</p>
	{/if}
	{#if sound.late && sound.on && clock.playing && !whole.on}
		<p class="text-sm" role="status">The sound is still on its way.</p>
	{/if}
	{#if !whole.on && cut}
		<Save {saving} start={() => viewed.manifest && saving.start(viewed.manifest, cut)} />
		<Lanes {cut} {clock} />
	{/if}
</EngineView>

<style>
	.filling {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		pointer-events: none;
	}
</style>
