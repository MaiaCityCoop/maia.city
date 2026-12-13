<script lang="ts">
	import { ago, short } from './format';
	import { chart, formatValue, readingSource, type GateHistory } from './gate-numbers';
	let { g }: { g: GateHistory } = $props();
	const latest = $derived(g.latest);
	/** Verdicts on main, oldest first: the system's own history (PR runs are listed, not plotted). */
	const onMain = $derived(g.verdicts.filter((v) => v.ref === 'refs/heads/main').reverse());
	const TREND = { w: 600, h: 120 };
	/** Value and limit on one scale; the limit only where every verdict recorded one. */
	const trend = $derived.by(() => {
		const values = onMain.map((v) => Number(v.value));
		const limits = onMain.every((v) => v.limit_value != null)
			? onMain.map((v) => Number(v.limit_value))
			: [];
		const value = chart(values, TREND.w, TREND.h, limits);
		if (!value) return null;
		return { value, limit: chart(limits, TREND.w, TREND.h, values) };
	});
</script>

<section class="numbers panel" data-pass={latest?.pass ?? null}>
	<div class="figures">
		<div class="figure latest">
			<span class="label text-micro">Latest</span>
			<span class="big">{formatValue(latest?.value)}</span>
			{#if latest}
				<small class="text-xs">
					{readingSource(latest)} ·
					{short(latest.commit_sha)}
					· {ago(latest.at)}
				</small>
			{/if}
		</div>
		<div class="figure">
			<span class="label text-micro">Limit</span>
			<span class="big">{formatValue(latest?.limit)}</span>
			<small class="text-xs">rule {g.rule}</small>
		</div>
		<div class="figure">
			<span class="label text-micro">Baseline</span>
			<span class="big">{formatValue(g.baseline)}</span>
			<small class="text-xs">
				{g.baseline == null ? 'No baseline recorded' : 'historical best on main'}
			</small>
		</div>
	</div>
	{#if trend}
		<svg
			class="trend"
			viewBox={`-4 -4 ${TREND.w + 8} ${TREND.h + 8}`}
			preserveAspectRatio="none"
			aria-label={`Historical values on main over ${onMain.length} commits, with its limit`}
		>
			{#if trend.limit}
				<polyline class="limit-line" points={trend.limit.points} />
			{/if}
			<polyline class="value-line" points={trend.value.points} />
		</svg>
		<p class="legend text-caption">
			<span class="key value"></span> value <span class="key limit"></span> limit · last
			{onMain.length}
			historical runs on main
		</p>
	{:else}
		<p class="empty flush">The trend appears after two historical runs on main.</p>
	{/if}
</section>

<style>
	.numbers {
		padding: 1.2rem 1.6rem;
		margin-bottom: 0.8rem;
	}
	.figures {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 3rem;
		margin-bottom: 0.9rem;
	}
	.figure {
		display: grid;
		gap: 0.2rem;
	}
	.label {
		text-transform: uppercase;
		color: var(--muted);
	}
	.big {
		font-size: var(--text-metric);
		font-weight: 600;
		line-height: 1;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	[data-pass='true'] .latest .big {
		color: var(--green);
	}
	[data-pass='false'] .latest .big {
		color: var(--red);
	}
	.trend {
		width: 100%;
		height: 8rem;
	}
	.trend polyline {
		fill: none;
		vector-effect: non-scaling-stroke;
	}
	.value-line {
		stroke: var(--navy);
		stroke-width: 2.5;
	}
	.limit-line {
		stroke: var(--red);
		stroke-width: 1.5;
		stroke-dasharray: 6 4;
	}
	.legend {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin: 0.3rem 0 0;
		color: var(--muted);
	}
	.key {
		display: inline-block;
		width: 1rem;
		border-top: 2.5px solid var(--navy);
	}
	.key.limit {
		margin-left: 0.6rem;
		border-top: 1.5px dashed var(--red);
	}
	small {
		color: var(--muted);
	}
</style>
