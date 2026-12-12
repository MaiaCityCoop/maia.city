<script lang="ts">
	// I-117: one row for a gate wherever gates are listed (a Skill's list, an intent's page). The
	// line shows the title, the status and, for a measured gate, the latest value beside its
	// limit; its trend sits in its own fixed box and only when there is something to see. The
	// description and the way into the gate open on tap, so a long description never fills the
	// screen.
	import { chart, formatValue, worthDrawing } from './gate-numbers';

	let {
		name,
		title,
		description = '',
		status,
		value = null,
		limit = null,
		trend = [],
		meta = '',
		onOpen
	}: {
		name: string;
		title: string;
		description?: string;
		status: string;
		value?: number | null;
		limit?: number | null;
		trend?: number[];
		meta?: string;
		onOpen: (name: string) => void;
	} = $props();

	const SPARK = { w: 96, h: 24 };
	const spark = $derived(
		worthDrawing(trend.map(Number)) ? chart(trend.map(Number), SPARK.w, SPARK.h) : null
	);
</script>

<details class="gate-row" data-status={status}>
	<summary>
		<span class="dot"></span>
		<span class="title">{title}</span>
		<span class="badge status">{status}</span>
		{#if value !== null}
			<span class="numbers">
				<span class="big">{formatValue(value)}</span>
				<span class="limit">limit {formatValue(limit)}</span>
			</span>
		{/if}
		{#if spark}
			<span class="trend-box">
				<svg
					class="spark"
					viewBox={`-2 -2 ${SPARK.w + 4} ${SPARK.h + 4}`}
					preserveAspectRatio="none"
					aria-label={`Trend on main: ${trend.map(formatValue).join(', ')}`}
				>
					<polyline points={spark.points} />
				</svg>
			</span>
		{/if}
	</summary>
	<div class="more">
		{#if description}
			<p class="desc">{description}</p>
		{/if}
		<p class="meta">{name}{meta ? ` · ${meta}` : ''}</p>
		<button type="button" class="open" aria-label={`Open ${title}`} onclick={() => onOpen(name)}>
			Open {name}
		</button>
	</div>
</details>

<style>
	.gate-row summary {
		display: grid;
		grid-template-columns: 0.8rem minmax(0, 1fr) auto auto auto;
		align-items: center;
		gap: 0.6rem;
		padding: 0.6rem 0.2rem;
		cursor: pointer;
		list-style: none;
	}
	.gate-row summary::-webkit-details-marker {
		display: none;
	}
	.gate-row summary:focus-visible {
		outline: 2px solid var(--amber);
		border-radius: 8px;
	}
	.dot {
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		border: 2px solid var(--muted);
		box-sizing: border-box;
	}
	[data-status='pass'] .dot {
		background: var(--green);
		border-color: var(--green);
	}
	[data-status='fail'] .dot {
		background: var(--red);
		border-color: var(--red);
	}
	[data-status='guideline'] .dot {
		border-style: dashed;
	}
	.title {
		color: var(--ink);
		font-weight: 500;
		min-width: 0;
	}
	[data-status='pass'] .status {
		color: var(--green);
		border-color: currentColor;
	}
	[data-status='fail'] .status {
		color: var(--red);
		border-color: currentColor;
	}
	.numbers {
		display: flex;
		align-items: baseline;
		gap: 0.35rem;
		white-space: nowrap;
	}
	.big {
		font-size: 1.15rem;
		font-weight: 600;
		line-height: 1;
		color: var(--ink);
	}
	.limit {
		font-size: 0.72rem;
		color: var(--muted);
	}
	/* The trend's own box: fixed size, nothing drawn outside it, never over the text. */
	.trend-box {
		display: block;
		width: 4rem;
		height: 1.2rem;
		overflow: hidden;
	}
	.spark {
		display: block;
		width: 100%;
		height: 100%;
	}
	.spark polyline {
		fill: none;
		stroke: var(--navy);
		stroke-width: 1.5;
		vector-effect: non-scaling-stroke;
	}
	.more {
		padding: 0 0.2rem 0.7rem 1.4rem;
		display: grid;
		gap: 0.35rem;
		justify-items: start;
	}
	.desc {
		margin: 0;
		font-size: 0.86rem;
		color: var(--text);
		line-height: 1.45;
	}
	.meta {
		margin: 0;
		font-size: 0.72rem;
		color: var(--muted);
	}
	.open {
		font-size: 0.8rem;
	}
	@media (max-width: 560px) {
		.gate-row summary {
			grid-template-columns: 0.8rem minmax(0, 1fr) auto;
		}
		.numbers,
		.trend-box {
			grid-column: 2 / -1;
		}
	}
</style>
