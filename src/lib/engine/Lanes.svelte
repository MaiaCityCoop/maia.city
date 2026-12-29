<script lang="ts">
	// A film's lanes under its picture: a ruler, one head through all of them, and what lies when.
	// It only shows and goes there: every change of a film is an agent's, by op.
	import { untrack } from 'svelte';
	import { playtime } from '../format';
	import type { Clock } from './clock.svelte';
	import type { Timetable } from './cut';
	import { rowsOf, stepOf } from './lanes';

	let { cut, clock }: { cut: Timetable; clock: Clock } = $props();

	/** Pixels a second: at first the whole film, or as much of it as can be read. */
	const LEAST = 10;
	let wide = $state(0);
	let left = $state(0);
	let picked = $state<number | null>(null);
	let view = $state<HTMLElement>();
	const long = $derived(Math.max(cut.seconds, 0.1));
	const fit = $derived(wide / long);
	const scale = $derived(picked ?? Math.max(fit, LEAST));
	const step = $derived(stepOf(scale));
	const marks = $derived(Array.from({ length: Math.ceil(long / step) }, (_, i) => i * step));
	const head = $derived(Math.min(clock.second, long) * scale);

	const rows = $derived(new Map(cut.lanes.map((lane) => [lane.id, rowsOf(lane.clips)])));
	const now = $derived(cut.at(clock.second).shot);

	/** The head stays in view: the lanes turn a page when it leaves them. */
	$effect(() => {
		const from = untrack(() => left);
		if (view && (head < from || head > from + wide * 0.9)) view.scrollLeft = head - wide * 0.1;
	});
	const zoom = (by: number) => (picked = Math.min(Math.max(scale * by, fit), 120));

	function seek(second: number) {
		clock.playing = false;
		clock.go(second);
	}
	function scrub(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
		else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
		seek((e.clientX - e.currentTarget.getBoundingClientRect().left) / scale);
	}
	/** The start of a clip, and not the last moment of the one before. */
	const start = (at: number) => clock.go(at + 0.001);
</script>

<div class="editor" role="group" aria-label="Lanes of the film">
	<div class="names text-2xs">
		<div class="zoom">
			<button type="button" aria-label="Show more of the film" onclick={() => zoom(1 / 1.6)}>
				−
			</button>
			<button type="button" aria-label="Show it larger" onclick={() => zoom(1.6)}>+</button>
		</div>
		{#each cut.lanes as lane (lane.id)}
			<span class="name" style:--rows={rows.get(lane.id)?.count}>{lane.name}</span>
		{/each}
	</div>
	<div
		class="view"
		bind:this={view}
		bind:clientWidth={wide}
		onscroll={(e) => (left = e.currentTarget.scrollLeft)}
	>
		<div class="all" style:--scale={`${scale}px`} style:--long={long}>
			<div class="ruler text-2xs" role="presentation" onpointerdown={scrub} onpointermove={scrub}>
				{#each marks as at (at)}
					<span class="mark" style:--at={at}>{playtime(at).slice(0, -2)}</span>
				{/each}
			</div>
			{#each cut.lanes as lane (lane.id)}
				<div
					class="lane {lane.kind}"
					role="group"
					aria-label={lane.name}
					style:--rows={rows.get(lane.id)?.count}
				>
					{#each lane.clips as clip (clip.id)}
						<button
							type="button"
							class="clip text-2xs"
							class:now={clip.id === now && lane.id === 'video'}
							style:--at={clip.at}
							style:--for={clip.seconds}
							style:--in={rows.get(lane.id)?.row.get(clip.id)}
							style:--voice={clip.color}
							class:loose={clip.goes === null}
							title={clip.goes ? `${clip.text} (goes with ${clip.goes})` : clip.text}
							onclick={() => start(clip.at)}
						>
							<span class="text">{clip.text}</span>
						</button>
					{:else}
						<span class="nothing text-2xs">{lane.empty}</span>
					{/each}
				</div>
			{/each}
			<div class="head" style:transform={`translateX(${head}px)`}></div>
		</div>
	</div>
</div>

<style>
	.editor {
		--row: 2.25rem;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		overflow: hidden;
		border-radius: var(--radius-sm);
		background: var(--sand);
		color: var(--ink);
	}
	.names,
	.all {
		display: grid;
		grid-template-rows: 1.75rem;
		row-gap: 2px;
		padding-bottom: var(--space-2);
	}
	.name,
	.lane {
		height: calc(var(--rows, 1) * var(--row));
	}
	.name,
	.zoom {
		display: flex;
		align-items: center;
		padding-inline: var(--space-3);
	}
	.zoom {
		padding-inline: 0;
	}
	.zoom button {
		flex: 1;
		height: 100%;
		padding: 0;
		text-align: center;
		color: inherit;
		font-size: var(--text-md);
	}
	.view {
		overflow-x: auto;
		overscroll-behavior-x: contain;
	}
	.all {
		position: relative;
		width: calc(var(--long) * var(--scale));
		min-width: 100%;
	}
	.ruler {
		position: relative;
		cursor: ew-resize;
		touch-action: none;
		user-select: none;
	}
	.mark {
		position: absolute;
		inset: 0 auto 0 calc(var(--at) * var(--scale));
		padding-left: var(--space-1);
		border-left: 1px solid var(--pale);
		color: var(--ink-2);
		pointer-events: none;
	}
	.lane {
		position: relative;
		background: var(--ground);
	}
	.clip {
		--tint: var(--leaf);
		position: absolute;
		top: calc(var(--in, 0) * var(--row) + 2px);
		left: calc(var(--at) * var(--scale));
		height: calc(var(--row) - 4px);
		width: calc(var(--for) * var(--scale) - 2px);
		overflow: clip;
		padding: 0 var(--space-1);
		border-left: 3px solid var(--tint);
		border-radius: var(--radius-xs);
		background: color-mix(in srgb, var(--tint) 22%, var(--paper));
		color: var(--ink);
		text-align: left;
	}
	/* It stands by itself: nothing takes it along. */
	.loose {
		border: 1px solid var(--tint);
	}
	/* Of a clip that began before what is in view, the words are still there. */
	.text {
		position: sticky;
		left: var(--space-1);
		display: inline-block;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		vertical-align: middle;
	}
	.video .now {
		background: var(--ink);
		color: var(--paper);
	}
	.subtitles .clip {
		--tint: color-mix(in srgb, var(--voice, var(--pale)) 75%, var(--ink));
	}
	.sound .clip {
		--tint: var(--ink-lift);
	}
	.speed .clip {
		--tint: var(--coral);
	}
	.light .clip {
		--tint: var(--sun);
	}
	.nothing {
		position: sticky;
		left: var(--space-3);
		line-height: var(--row);
		color: var(--ink-2);
	}
	.head {
		position: absolute;
		inset: 0 auto 0 -1px;
		width: 2px;
		background: var(--coral);
		pointer-events: none;
		will-change: transform;
	}
</style>
