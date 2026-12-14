<script lang="ts">
	// How the pipeline does, under the flows it runs on: a signal that crossed its threshold stands
	// out, the quiet ones fold away. Admins only, like the page.
	import { op, query } from './data.svelte';
	import { stamp } from './format';
	import Icon from './Icon.svelte';
	import { healthHead, healthLines, type PipelineHealth } from './pipeline-health';
	import { throughputLines, type Throughput } from './throughput';

	const health = query(() => op<PipelineHealth>('pipeline.health'), { every: 60_000 });
	const throughput = query(() => op<Throughput>('harness.metrics'), { every: 300_000 });
	const signals = $derived(health.value ? healthLines(health.value) : []);
	const head = $derived(health.value ? healthHead(health.value) : null);
	const crossed = $derived(signals.filter((s) => s.crossed));
	const lines = $derived(throughput.value ? throughputLines(throughput.value) : []);
	const error = $derived(health.error ?? throughput.error);
</script>

<section class="pipeline" aria-label="Pipeline" aria-busy={health.loading || throughput.loading}>
	{#if error}
		<p class="error" role="alert">{error}</p>
	{:else if !health.value && !throughput.value}
		<p role="status">Loading the pipeline…</p>
	{/if}
	{#if signals.length || head}
		<article class="card">
			<h2 class="eyebrow"><Icon name="gauge" size={14} /> Pipeline health</h2>
			{#if head}
				<p class:crossed={head.bad} role={head.bad ? 'alert' : undefined}>{head.text}</p>
			{/if}
			{#each crossed as s (s.name)}
				<div>
					<p class="crossed">{s.text}</p>
					<p class="text-sm">{s.why}</p>
				</div>
			{/each}
			<details>
				<summary class="text-sm">Every signal</summary>
				<ul class="text-sm">
					{#each signals as s (s.name)}
						<li>{s.text}</li>
					{/each}
				</ul>
			</details>
		</article>
	{/if}
	{#if throughput.value}
		<article class="card">
			<h2 class="eyebrow">
				<Icon name="gauge" size={14} /> Throughput · last 7 days through
				{stamp(throughput.value.to)} UTC
			</h2>
			<ul class="text-sm">
				{#each lines as l, i (i)}
					<li>{l}</li>
				{/each}
			</ul>
		</article>
	{/if}
</section>

<style>
	.pipeline {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(22rem, 100%), 1fr));
		align-items: start;
		gap: 0.9rem;
		padding: 1rem 0 var(--bar-room);
	}
	.card {
		display: grid;
		gap: 0.5rem;
		min-width: 0;
		padding: 1.1rem 1.25rem;
		overflow-wrap: anywhere;
	}
	.card :is(h2, p, ul) {
		margin: 0;
	}
	.card ul {
		display: grid;
		gap: 0.2rem;
		padding-left: 1.1rem;
	}
	.crossed {
		color: var(--red);
		font-weight: 600;
	}
	summary {
		color: var(--muted);
		cursor: pointer;
	}
</style>
