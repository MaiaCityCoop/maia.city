<script lang="ts" module>
	import type { IconName } from '../Icon.svelte';
	import type { NodeType } from './graph';

	/** One node vocabulary for every flow: what each type is called and the icon it carries. */
	export const TYPES: Record<NodeType, { label: string; icon: IconName }> = {
		trigger: { label: 'Trigger', icon: 'bolt' },
		actor: { label: 'Actor', icon: 'frame' },
		state: { label: 'State', icon: 'node' },
		operation: { label: 'Operation', icon: 'diamond' },
		outbox: { label: 'Outbox', icon: 'tray' },
		adapter: { label: 'Adapter', icon: 'plug' },
		lane: { label: 'Who acts', icon: 'people' },
		step: { label: 'Step', icon: 'node' }
	};
</script>

<script lang="ts">
	// I-317: one node of the flow canvas, drawn by its type: a trigger with its source, an actor's
	// frame, a state with its numbers, the operation, the outbox and an adapter. A tap opens it in
	// the inspector; a lit node is on the picked route, the node where it rests pulses with why.
	import Icon from '../Icon.svelte';
	import type { FlowNode } from './graph';

	let {
		node: n,
		lit,
		here,
		why,
		selected,
		onpick
	}: {
		node: FlowNode;
		lit: boolean;
		here: boolean;
		why: string | undefined;
		selected: boolean;
		onpick: () => void;
	} = $props();
</script>

{#if n.type === 'lane'}
	<!-- I-369: a lane: one party's band across the story, its name at the left. -->
	<div
		class="band"
		style:left="{n.x}px"
		style:top="{n.y}px"
		style:width="{n.w}px"
		style:height="{n.h}px"
	>
		<span class="who text-sm">
			{#if n.sub}
				<span class="flow text-xs">{n.sub}</span>
			{/if}
			<strong>{n.name}</strong>
		</span>
	</div>
{:else if n.type === 'step'}
	<!-- I-369: a step: who does what in one sentence, its detail, its numbers and its plumbing. -->
	<button
		type="button"
		class="node step"
		class:lit
		class:here
		class:selected
		class:traced={n.traced}
		class:end={n.end}
		style:left="{n.x}px"
		style:top="{n.y}px"
		style:width="{n.w}px"
		style:height="{n.h}px"
		aria-pressed={selected}
		aria-label={`Step: ${n.name}${n.sub ? `, ${n.sub}` : ''}`}
		onclick={onpick}
	>
		{#if n.start}
			<span class="start radius-pill text-xs">Start · {n.start}</span>
		{/if}
		<span class="title">{n.name}</span>
		{#if n.sub}
			<span class="sub text-xs">{n.sub}</span>
		{/if}
		{#if why}
			<span class="why text-xs">{why}</span>
		{:else if n.stats}
			<span class="count text-xs">
				{n.stats.instances} in it now{#if n.stats.waiting}
					&nbsp;· {n.stats.waiting} waiting
				{/if}{#if n.stats.failed}
					&nbsp;·
					<span class="bad">{n.stats.failed} failed</span>
				{/if}
			</span>
		{:else if n.traced}
			<span class="count text-xs">from the trace</span>
		{/if}
		{#if n.note}
			<span class="note text-xs">{n.note}</span>
		{/if}
		{#if n.end}
			<span class="endmark radius-pill text-xs">End</span>
		{/if}
	</button>
{:else}
	<button
		type="button"
		class="node {n.type}"
		class:lit
		class:here
		class:selected
		class:initial={n.initial}
		data-source={n.source}
		style:left="{n.x}px"
		style:top="{n.y}px"
		style:width="{n.w}px"
		style:height="{n.h}px"
		aria-pressed={selected}
		aria-label={`${TYPES[n.type].label} ${n.name}${n.kind && n.type !== 'actor' ? ` of ${n.kind}` : ''}`}
		onclick={onpick}
	>
		<span class="head">
			<span class="mark"><Icon name={TYPES[n.type].icon} size={15} /></span>
			<span class="type text-xs tracking-label"
				>{n.type === 'actor' ? 'Actor' : TYPES[n.type].label}</span
			>
			<strong class="text-xs">{n.name}</strong>
		</span>
		{#if why}
			<span class="why text-xs">{why}</span>
		{:else if n.stats}
			<span class="sub text-xs">
				{n.stats.instances} in it{#if n.stats.waiting}
					&nbsp;· {n.stats.waiting} waiting
				{/if}{#if n.stats.failed}
					&nbsp;·
					<span class="bad">{n.stats.failed} failed</span>
				{/if}
			</span>
		{:else if n.sub}
			<span class="sub text-xs">{n.sub}</span>
		{/if}
	</button>
{/if}

<style>
	.node {
		--tone: var(--navy);
		position: absolute;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.15rem;
		padding: 0.35rem 0.6rem;
		border: 1.5px solid color-mix(in srgb, var(--tone) 45%, var(--line));
		border-radius: var(--radius-sm);
		background: var(--card-2);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		text-align: left;
		cursor: pointer;
		overflow: hidden;
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
	}
	.mark {
		display: flex;
		flex: none;
		color: var(--tone);
	}
	.type {
		flex: none;
		color: var(--tone);
		font-weight: 600;
		text-transform: uppercase;
	}
	strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-family: var(--mono);
	}
	.sub,
	.why {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--muted);
	}
	.why {
		color: var(--amber-dark);
	}
	.bad {
		color: var(--red);
	}
	/* Each type its own shape and tone. */
	.trigger {
		--tone: var(--coral);
		border-radius: var(--radius) var(--radius-sm) var(--radius-sm) var(--radius);
		padding-left: 0.9rem;
	}
	.trigger[data-source='schedule'] {
		--tone: var(--ember);
	}
	.actor {
		justify-content: flex-start;
		padding-top: 0.55rem;
		border-style: solid;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--navy) 5%, var(--card));
	}
	.actor .sub {
		white-space: nowrap;
	}
	.state.initial {
		border-style: dashed;
	}
	.operation {
		--tone: var(--ember);
		border-left-width: 5px;
	}
	.outbox {
		--tone: var(--muted);
		border-style: dashed;
		background: var(--card);
	}
	.adapter {
		--tone: var(--green);
		border-radius: var(--radius-sm) var(--radius) var(--radius) var(--radius-sm);
	}
	/* I-369: a story's lane band and its steps. */
	.band {
		position: absolute;
		box-sizing: border-box;
		border-top: 1px solid var(--line);
		background: color-mix(in srgb, var(--navy) 3%, transparent);
	}
	.band:nth-of-type(even) {
		background: transparent;
	}
	.who {
		position: absolute;
		top: 0.6rem;
		left: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		max-width: 7rem;
		color: var(--navy);
	}
	.who strong {
		font-family: inherit;
		white-space: normal;
	}
	.flow {
		color: var(--muted);
		font-family: var(--mono);
	}
	.step {
		justify-content: flex-start;
		gap: 0.1rem;
		overflow: visible;
		border-left-width: 4px;
	}
	.step.traced {
		border-style: dashed;
		border-left-style: solid;
	}
	.step.end {
		border-right-width: 4px;
	}
	.title {
		display: -webkit-box;
		overflow: hidden;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		color: var(--ink);
		font-weight: 600;
		line-height: 1.2;
	}
	.count {
		color: var(--navy);
		font-weight: 600;
	}
	.note {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--muted);
		font-family: var(--mono);
	}
	.start,
	.endmark {
		position: absolute;
		padding: 0.05rem 0.5rem;
		font-weight: 600;
		white-space: nowrap;
	}
	.start {
		top: -1.45rem;
		left: -4px;
		background: var(--coral);
		color: var(--card);
	}
	.endmark {
		top: calc(50% - 0.7rem);
		right: -3.1rem;
		background: var(--navy);
		color: var(--card);
	}
	.lit {
		border-color: var(--amber);
		background: color-mix(in srgb, var(--amber) 14%, var(--card-2));
	}
	.actor.lit {
		background: color-mix(in srgb, var(--amber) 6%, var(--card));
	}
	.selected {
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--navy) 35%, transparent);
	}
	.here {
		animation: pulse 1.6s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			box-shadow: 0 0 0 6px color-mix(in srgb, var(--amber) 45%, transparent);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.here {
			animation: none;
			box-shadow: 0 0 0 4px color-mix(in srgb, var(--amber) 55%, transparent);
		}
	}
</style>
