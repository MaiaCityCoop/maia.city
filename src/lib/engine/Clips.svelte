<script lang="ts">
	// The clips of a film over its picture, each a silent video that keeps to the film's clock. One
	// that is not here yet, or cannot be shown, leaves the world in view.
	import { untrack } from 'svelte';
	import { action } from '../data.svelte';
	import {
		ahead,
		clipAt,
		follow,
		inClip,
		mayBeOld,
		shareOf,
		turnOf,
		type VideoClip
	} from './clips';
	import type { ClipWatch } from './clip-watch';
	import { videoUrl } from './filmed';

	let {
		clips,
		second,
		playing,
		goes,
		late,
		watch,
		under = false,
		covers,
		moved
	}: {
		clips: VideoClip[];
		second: number;
		playing: boolean;
		/** Whether the film goes just now: to play, it may still stand for its sound. */
		goes: boolean;
		/** Whether this video, in view, is on its way to where the film is. */
		late: (video: HTMLVideoElement, is: boolean) => void;
		watch: ClipWatch;
		/** Never seen itself: the film draws its picture where it wants it. */
		under?: boolean;
		/** A video that stands shows another picture. */
		moved?: () => void;
		/** Told which clip hides the world now, if one does. */
		covers: (clip: VideoClip | undefined, video: HTMLVideoElement | undefined) => void;
	} = $props();

	let urls = $state.raw<ReadonlyMap<string, string>>(new Map());
	/** When each was asked for. */
	const asked = new Map<string, number>();
	/** Those that have a picture to show. */
	let ready = $state.raw<ReadonlySet<string>>(new Set());
	const now = $derived(clipAt(clips, second));
	const seen = $derived(now && ready.has(now.id) ? now : undefined);

	const loading = action(async (hashes: string[], old: () => boolean) => {
		for (const hash of hashes) {
			asked.set(hash, Date.now());
			const url = await videoUrl(hash);
			if (old()) return URL.revokeObjectURL(url);
			urls = new Map([...urls, [hash, url]]);
		}
	});
	/** One that is read while it plays and whose address has run out is asked for anew. */
	const broke = (clip: VideoClip) => () => {
		const url = urls.get(clip.video);
		if (!url || !mayBeOld(url, asked.get(clip.video) ?? 0, Date.now())) return;
		ready = new Set([...ready].filter((id) => id !== clip.id));
		const mine = hashes;
		void loading.run([clip.video], () => mine !== hashes);
	};
	const hashes = $derived([...new Set(clips.map((c) => c.video))].join(' '));
	$effect(() => {
		const all = hashes.split(' ').filter(Boolean);
		let old = false;
		void loading.run(all, () => old);
		return () => {
			old = true;
			for (const url of untrack(() => urls).values()) URL.revokeObjectURL(url);
			[urls, ready] = [new Map(), new Set()];
		};
	});
	$effect(() => {
		covers(seen, seen && videos.get(seen.id));
		return () => covers(undefined, undefined);
	});

	const videos = new Map<string, HTMLVideoElement>();
	/** Before its turn it waits where it will start. */
	const keeps = (clip: VideoClip) => (video: HTMLVideoElement) => {
		videos.set(clip.id, video);
		const there = () => late(video, false);
		video.addEventListener('seeked', there);
		$effect(() => {
			const mine = turnOf(clip, second);
			const inView = mine && second >= clip.at;
			const to = mine ? inClip(clip, second) : clip.skip - ahead(clip);
			follow(video, to, mine && playing && goes, inView);
			late(video, playing && inView && video.seeking);
			if (playing) watch.kept(video, inView);
		});
		const unwatch = watched(video, () => goes && turnOf(clip, second) && second >= clip.at);
		return () => {
			unwatch?.();
			video.removeEventListener('seeked', there);
			there();
		};
	};
	/** Tells of each picture the browser puts there, where it says so. */
	function watched(video: HTMLVideoElement, inView: () => boolean) {
		if (!('requestVideoFrameCallback' in video)) return;
		const next = (now: number) => {
			watch.picture(now, untrack(inView));
			call = video.requestVideoFrameCallback(next);
		};
		let call = video.requestVideoFrameCallback(next);
		return () => video.cancelVideoFrameCallback(call);
	}
	const here = (id: string) => () => (ready = new Set([...ready, id]));
</script>

{#each clips as clip (clip.id)}
	{@const url = urls.get(clip.video)}
	{#if url}
		<video
			src={url}
			crossorigin="anonymous"
			muted
			playsinline
			disablepictureinpicture
			preload="auto"
			aria-hidden="true"
			style:opacity={!under && seen?.id === clip.id ? shareOf(clip, second) : 0}
			onloadeddata={here(clip.id)}
			onseeked={moved}
			onerror={broke(clip)}
			{@attach keeps(clip)}
		></video>
	{/if}
{/each}
{#if loading.error}
	<p class="error text-sm radius-sm" role="alert">{loading.error}</p>
{/if}

<style>
	video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
	}
	p {
		position: absolute;
		inset: auto var(--space-3) var(--space-3);
		margin: 0;
		padding: var(--space-3);
		background: var(--paper);
	}
</style>
