<script lang="ts">
	// The home and the only way into an app (I-154), as a composed bento grid (I-158): feature
	// cards span two columns and rows, wide ones two columns, small ones one, as the app registry
	// (apps.ts) says; the order there packs without holes at every width. Each card: the group as
	// eyebrow, a serif title, one short line, a live figure and the amber arrow; one card is navy.
	import { op, query } from './data.svelte';
	import { appsFor, type AppView } from './apps';
	import Icon from './Icon.svelte';
	import { COLUMN_LABEL as INTENT_LABEL, COLUMNS as INTENT_COLUMNS } from './stages';
	import { COLUMNS, type Column } from '../../api/shared';
	import { COLUMN_LABEL } from './stories-view';

	let { role, onGo }: { role: string; onGo: (view: AppView) => void } = $props();
	const apps = $derived(appsFor(role));

	type Summary = {
		intents: Record<string, number>;
		/** I-75: by what they point at, as the Artifacts page groups them. */
		artifacts: Record<'file' | 'link', number>;
		trace: number;
		gates: number;
		/** I-139: stories by the column they sit in, and the posts that are live. */
		stories: { columns: Record<Column, number>; posted: number };
	};
	const dashboard = query(
		async () => (role === 'admin' ? op<Summary>('dashboard.summary') : null),
		{ every: 60_000 }
	);
	const s = $derived(dashboard.value);

	const sum = (o: Record<string, number> | undefined, keys?: string[]) =>
		Object.entries(o ?? {})
			.filter(([k]) => !keys || keys.includes(k))
			.reduce((n, [, v]) => n + v, 0);
	/** In flight: every stage before live. */
	const FLIGHT = INTENT_COLUMNS.filter((st) => st !== 'live');

	/** The card's live figure: a number and what it counts; null where the app has none yet. */
	function figure(view: AppView): { n: number; unit: string } | null {
		if (!s) return null;
		if (view === 'intents') return { n: sum(s.intents, FLIGHT), unit: 'in flight' };
		if (view === 'artifacts') return { n: sum(s.artifacts), unit: 'artifacts' };
		if (view === 'gates') return { n: s.gates, unit: 'gates' };
		if (view === 'stories')
			return { n: sum(s.stories.columns), unit: `stories · ${s.stories.posted} live` };
		return null;
	}
</script>

{#if dashboard.error}
	<p class="error" role="alert">{dashboard.error}</p>
{/if}

{#if role === 'admin' && dashboard.loading && dashboard.value === undefined}
	<p role="status" class="empty">Loading dashboard figures…</p>
{/if}
<div class="grid">
	{#each apps as app (app.view)}
		{@const f = figure(app.view)}
		<button
			type="button"
			class="tile panel panel-control {app.size}"
			class:accent={app.accent}
			data-app={app.view}
			onclick={() => onGo(app.view)}
			aria-label="Open {app.title.toLowerCase()}"
		>
			<span class="eyebrow"><Icon name={app.icon} size={14} /> {app.group}</span>
			<span class="title">{app.title}</span>
			<span class="line text-item">{app.line}</span>
			{#if app.size === 'feature' && app.view === 'intents'}
				<span class="strip">
					{#each INTENT_COLUMNS as st (st)}
						<span class="cell radius-sm" data-state={st}>
							<span class="n">{s ? (s.intents[st] ?? 0) : '—'}</span>
							<span class="lbl tracking-button">{INTENT_LABEL[st]}</span>
						</span>
					{/each}
				</span>
			{:else if app.size === 'feature' && app.view === 'stories'}
				<span class="strip">
					{#each COLUMNS as c (c)}
						<span class="cell radius-sm" data-column={c}>
							<span class="n">{s ? (s.stories.columns[c] ?? 0) : '—'}</span>
							<span class="lbl tracking-button">{COLUMN_LABEL[c]}</span>
						</span>
					{/each}
				</span>
			{/if}
			<span class="foot">
				{#if f}
					<span class="big">{f.n}</span><span class="unit text-detail">{f.unit}</span>
				{/if}
				<span class="go radius-circle"><Icon name="arrow" size={16} /></span>
			</span>
		</button>
	{/each}
</div>

<style>
	/* Mobile first: one column; the breakpoints are apps.ts's BENTO (tablet 2, desktop 4). Rows
	   are half a game-home card; on the desktop grid a feature card takes two of them. */
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr));
		grid-auto-rows: minmax(9.5rem, auto);
		gap: 0.9rem;
	}
	@media (min-width: 560px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.tile.feature,
		.tile.wide {
			grid-column: span 2;
		}
	}
	@media (min-width: 900px) {
		.grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		.tile.feature {
			grid-row: span 2;
		}
	}
	.tile {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding: 1.1rem 1.25rem;
		transition:
			transform 0.15s ease,
			box-shadow 0.15s ease;
	}
	.tile:hover {
		transform: translateY(-2px);
	}
	.tile:focus-visible {
		outline: 2px solid var(--amber);
		outline-offset: 3px;
	}
	.eyebrow {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin: 0;
	}
	.title {
		font-family: var(--serif);
		font-size: var(--text-tile);
		line-height: 1.05;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.feature .title {
		font-size: var(--text-feature);
	}
	.line {
		line-height: 1.4;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(4.2rem, 1fr));
		gap: 0.35rem;
		margin-top: 0.4rem;
	}
	.cell {
		display: grid;
		gap: 0.1rem;
		padding: 0.4rem 0.5rem;
		background: var(--card-2);
		border: 1px solid var(--line);
		min-width: 0;
	}
	.cell .n {
		font-family: var(--serif);
		font-size: var(--text-count);
		line-height: 1;
		color: var(--ink);
	}
	.lbl {
		font-size: var(--text-counter-label);
		text-transform: uppercase;
		color: var(--muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.foot {
		margin-top: auto;
		display: flex;
		align-items: baseline;
		gap: 0.4rem;
		min-width: 0;
	}
	.big {
		font-family: var(--serif);
		font-size: var(--text-stat);
		line-height: 1;
		color: var(--green);
	}
	.unit {
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.go {
		margin-left: auto;
		align-self: center;
		flex: none;
		width: 2.3rem;
		height: 2.3rem;
		display: grid;
		place-items: center;
		background: var(--amber);
		color: var(--amber-ink);
	}
	.accent {
		background: var(--navy);
	}
	.accent .eyebrow,
	.accent .line,
	.accent .unit {
		color: color-mix(in srgb, var(--navy-ink) 80%, transparent);
	}
	.accent .title,
	.accent .big {
		color: var(--navy-ink);
	}
</style>
