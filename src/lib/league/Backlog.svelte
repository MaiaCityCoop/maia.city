<script lang="ts">
	// The backlog as a board: one column for each stage.
	import { ago } from '../format';
	import Icon from '../Icon.svelte';
	import { beside, host, type Listed, nameOf, ORDER, type Stage, STAGES } from './backlog';
	import { CATEGORIES } from './league';

	let {
		list,
		busy,
		onmove,
		onopen
	}: {
		list: Listed[];
		busy: boolean;
		onmove: (id: string, stage: Stage) => void;
		onopen: (id: string) => void;
	} = $props();

	/** So many cards a column shows at first, and more at each tap. */
	const STEP = 40;
	let most = $state<Partial<Record<Stage, number>>>({});

	let held = $state<Listed | null>(null);
	let over = $state<Stage | null>(null);
	function drop(stage: Stage) {
		if (held && held.stage !== stage && !busy) onmove(held.id, stage);
		[held, over] = [null, null];
	}
</script>

{#snippet step(e: Listed, to: Stage | undefined, back: boolean)}
	{#if to}
		<button
			type="button"
			class="step edged text-xs"
			class:back
			disabled={busy}
			aria-label={`Move ${nameOf(e)} to ${STAGES[to]}`}
			onclick={() => onmove(e.id, to)}
		>
			{#if back}
				<Icon name="back" size={14} />
			{/if}
			{STAGES[to]}
			{#if !back}
				<Icon name="arrow" size={14} />
			{/if}
		</button>
	{/if}
{/snippet}

<div class="board">
	{#each ORDER as stage (stage)}
		{@const here = list.filter((e) => e.stage === stage)}
		{@const upTo = most[stage] ?? STEP}
		<div
			class="column panel"
			class:over={over === stage}
			role="group"
			aria-label={STAGES[stage]}
			ondragover={(e) => {
				e.preventDefault();
				over = stage;
			}}
			ondrop={() => drop(stage)}
		>
			<header>
				<h2 class="eyebrow">{STAGES[stage]}</h2>
				<span class="text-sm">{here.length}</span>
			</header>
			<ul class="list">
				{#each here.slice(0, upTo) as e (e.id)}
					<li
						class="entry"
						draggable="true"
						ondragstart={() => (held = e)}
						ondragend={() => ([held, over] = [null, null])}
					>
						<span class="eyebrow">{e.country ?? 'Country open'} · {ago(e.created_at)}</span>
						<button type="button" class="name text-lg" onclick={() => onopen(e.id)}>
							{nameOf(e)}
						</button>
						{#if e.startup && e.founders}
							<span class="text-sm">{e.founders}</span>
						{/if}
						{#if e.line}
							<p class="text-md">{e.line}</p>
						{/if}
						{#if e.categories.length}
							<span class="good">
								{#each e.categories as c (c)}
									<span class="chip">{CATEGORIES[c]}</span>
								{/each}
							</span>
						{/if}
						<button type="button" class="read text-sm" onclick={() => onopen(e.id)}>
							{e.told ? 'Read the summary' : 'Open, no summary yet'}
						</button>
						<span class="text-xs">
							From {e.by ?? 'somebody'}
							{#if e.site}
								·
								<a href={e.site} target="_blank" rel="noopener noreferrer external"
									>{host(e.site)}</a
								>
							{/if}
						</span>
						<span class="steps">
							{@render step(e, beside(stage, -1), true)}
							{@render step(e, beside(stage, 1), false)}
						</span>
					</li>
				{/each}
			</ul>
			{#if here.length > upTo}
				<button
					type="button"
					class="read more text-sm"
					onclick={() => (most = { ...most, [stage]: upTo + STEP })}
				>
					Show more, {here.length - upTo} left
				</button>
			{/if}
		</div>
	{/each}
</div>

<style>
	.board {
		display: grid;
		grid-template-columns: repeat(4, minmax(14rem, 1fr));
		gap: var(--space-3);
		align-items: start;
		overflow-x: auto;
		padding-bottom: var(--space-2);
	}
	.column {
		box-sizing: border-box;
		min-height: 16rem;
		padding: var(--space-3);
	}
	.over {
		background: var(--light-2);
	}
	header {
		display: flex;
		justify-content: space-between;
		margin-bottom: var(--space-3);
	}
	h2,
	p {
		margin: 0;
	}
	ul,
	.entry {
		display: grid;
		gap: var(--space-2);
	}
	.entry {
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-sm);
		background: var(--paper);
		cursor: grab;
		overflow-wrap: anywhere;
	}
	.name,
	.read {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		text-align: left;
		cursor: pointer;
	}
	.name {
		font-family: var(--heading);
		font-weight: 700;
		line-height: 1.2;
	}
	.more {
		padding: var(--space-3) var(--space-4);
	}
	.read {
		text-decoration: underline;
	}
	.good,
	.steps {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.steps {
		justify-content: space-between;
		margin-top: var(--space-1);
	}
	.step {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: 2rem;
		padding: 0 var(--space-3);
		border-radius: var(--radius-pill);
		font-weight: 600;
	}
	.step:not(.back) {
		margin-left: auto;
	}
	@media (max-width: 760px) {
		.board {
			grid-template-columns: repeat(4, 80vw);
			scroll-snap-type: x mandatory;
		}
		.column {
			scroll-snap-align: start;
		}
	}
</style>
