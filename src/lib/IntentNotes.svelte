<script lang="ts">
	import Markdown from './Markdown.svelte';
	import TraceItem from './TraceItem.svelte';
	import type { IntentDetail } from './intents.svelte';

	let { intent }: { intent: IntentDetail } = $props();
	let researchOpen = $state(false);
	let traceFilter = $state<string>('all');

	const KINDS = [
		'decided',
		'tried',
		'rejected',
		'tested',
		'learned',
		'blocked',
		'measured',
		'state',
		'note'
	];
	const kindsPresent = $derived(KINDS.filter((k) => intent.trace.some((t) => t.kind === k)));
	const trace = $derived(
		intent.trace.filter((t) => traceFilter === 'all' || t.kind === traceFilter)
	);
</script>

<div class="main">
	<section class="card record">
		<h3 class="eyebrow">Goal</h3>
		{#if intent.goal}
			<Markdown text={intent.goal} />
		{:else}
			<p class="empty flush">No goal written yet.</p>
		{/if}
	</section>

	<section class="card record">
		<div class="record-head">
			<h3 class="eyebrow">Research</h3>
			{#if intent.research}
				<button
					type="button"
					class="chip text-caption"
					onclick={() => (researchOpen = !researchOpen)}
				>
					{researchOpen ? 'Collapse' : 'Read all'}
				</button>
			{/if}
		</div>
		{#if intent.research}
			<div class:clamp={!researchOpen}><Markdown text={intent.research} /></div>
		{:else}
			<p class="empty flush">No research yet.</p>
		{/if}
	</section>

	<section class="card record">
		<div class="record-head">
			<h3 class="eyebrow">Trace</h3>
			<span class="count text-sm">{intent.trace.length} records</span>
		</div>
		{#if kindsPresent.length > 1}
			<div class="filters" role="group" aria-label="Trace filter">
				{#each ['all', ...kindsPresent] as k (k)}
					<button
						type="button"
						class="chip text-caption"
						class:on={traceFilter === k}
						onclick={() => (traceFilter = k)}
					>
						{k}
					</button>
				{/each}
			</div>
		{/if}
		<ol class="trace list text-md">
			{#each trace as t (t.id)}
				<TraceItem item={t} />
			{:else}
				<li class="empty flush">Nothing recorded yet.</li>
			{/each}
		</ol>
	</section>
</div>

<style>
	.count {
		color: var(--muted);
	}
	.chip {
		padding: 0.25rem 0.75rem;
	}
	.chip.on {
		background: var(--navy);
		border-color: var(--navy);
		color: var(--navy-ink);
	}
	.clamp {
		max-height: 9rem;
		overflow: hidden;
		mask-image: linear-gradient(to bottom, black 60%, transparent);
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin: 1rem 0 0.4rem;
	}
	.trace li {
		display: grid;
		grid-template-columns: 1.2rem 1fr;
		gap: 0.5rem;
		padding: 0.45rem 0;
		border-bottom: 1px solid var(--line);
	}
	.trace li:last-child {
		border-bottom: none;
	}
</style>
