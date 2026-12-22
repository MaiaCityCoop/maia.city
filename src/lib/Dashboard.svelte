<script lang="ts">
	import Card from './brand/Card.svelte';
	// The home and the only way into an app, as a composed bento grid: feature
	// cards span two columns and rows, wide ones two columns, small ones one, as the app registry
	// (apps.ts) says; the order there packs without holes at every width. Each card: the group as
	// eyebrow, a title, one short line, a live figure and the arrow; one card is ink.
	import { op, query } from './data.svelte';
	import { appsFor, type AppView } from './apps';
	import Icon from './Icon.svelte';
	import { COLUMNS, type Column } from '../../api/shared';
	import { COLUMN_LABEL } from './stories-view';

	let { role, onGo }: { role: string; onGo: (view: AppView) => void } = $props();
	const apps = $derived(appsFor(role));

	/** The card under the pointer: the motion card plays while it is this one. */
	let over = $state<AppView | null>(null);

	type Summary = {
		/** By what they point at, as the Artifacts page groups them. */
		artifacts: Record<'file' | 'link', number>;
		/** Stories by the column they sit in, and the posts that are live. */
		stories: { columns: Record<Column, number>; posted: number };
	};
	const dashboard = query(
		async () => (role === 'admin' ? op<Summary>('dashboard.summary') : null),
		{ every: 60_000 }
	);
	const s = $derived(dashboard.value);

	const sum = (o: Record<string, number> | undefined) =>
		Object.values(o ?? {}).reduce((n, v) => n + v, 0);

	/** The card's live figure: a number and what it counts; null where the app has none yet. */
	function figure(view: AppView): { n: number; unit: string } | null {
		if (!s) return null;
		if (view === 'artifacts') return { n: sum(s.artifacts), unit: 'artifacts' };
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
		<Card
			as="button"
			class={['tile', app.size, { accent: app.accent }]}
			data-app={app.view}
			onclick={() => onGo(app.view)}
			onpointerenter={() => (over = app.view)}
			onpointerleave={() => (over = null)}
			aria-label="Open {app.title.toLowerCase()}"
		>
			<span class="eyebrow"><Icon name={app.icon} size={14} /> {app.group}</span>
			<span class="title">{app.title}</span>
			<span class="line">{app.line}</span>
			{#if app.size === 'feature' && app.view === 'stories'}
				<span class="strip">
					{#each COLUMNS as c (c)}
						<span class="cell radius-sm" data-column={c}>
							<span class="n">{s ? (s.stories.columns[c] ?? 0) : '—'}</span>
							<span class="lbl">{COLUMN_LABEL[c]}</span>
						</span>
					{/each}
				</span>
			{/if}
			{#if app.view === 'motion'}
				<span class="preview radius-sm">
					<!-- Its own chunk, so the first load stays small. -->
					{#await import('./motion/Preview.svelte') then { default: Preview }}
						<Preview playing={over === 'motion'} />
					{/await}
				</span>
			{/if}
			<span class="foot">
				{#if f}
					<span class="big">{f.n}</span><span class="unit text-sm">{f.unit}</span>
				{/if}
				<span class="go control"><Icon name="arrow" size={16} /></span>
			</span>
		</Card>
	{/each}
</div>

<style>
	/* Mobile first: one column; the breakpoints are apps.ts's BENTO (tablet 2, desktop 4). Rows
	   are half a game-home card; on the desktop grid a feature card takes two of them. */
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr));
		grid-auto-rows: minmax(9.5rem, auto);
		gap: var(--card-gap);
	}
	@media (min-width: 560px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		:global(.tile.feature),
		:global(.tile.wide) {
			grid-column: span 2;
		}
	}
	@media (min-width: 900px) {
		.grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		:global(.tile.feature) {
			grid-row: span 2;
		}
	}
	.grid :global(.tile) {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.eyebrow {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin: 0;
	}
	.title {
		font-family: var(--heading);
		font-size: var(--text-2xl);
		line-height: 1.05;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.grid :global(.feature .title) {
		font-size: var(--text-display);
	}
	.line {
		line-height: 1.4;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(4.2rem, 1fr));
		gap: 0.35rem;
		margin-top: 0.4rem;
	}
	.preview {
		flex: 1;
		min-height: 9rem;
		margin: 0.4rem 0;
		overflow: hidden;
		background: var(--ground);
	}
	.cell {
		display: grid;
		gap: 0.1rem;
		padding: 0.4rem 0.5rem;
		background: var(--sand);
		min-width: 0;
	}
	.cell .n {
		font-family: var(--heading);
		font-size: var(--text-xl);
		line-height: 1;
		color: var(--ink);
	}
	.lbl {
		font-size: var(--text-2xs);
		color: var(--ink-2);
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
		font-family: var(--heading);
		font-size: var(--text-2xl);
		line-height: 1;
		color: var(--leaf);
	}
	.unit {
		color: var(--ink);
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
	}
	/* The one ink card. */
	.grid :global(.accent) {
		background: var(--ink);
		color: var(--paper);
	}
	.grid :global(.accent :is(.eyebrow, .line, .title, .big, .unit)) {
		color: inherit;
	}
	.grid :global(.accent .go) {
		background: var(--sun);
		color: var(--ink);
	}
</style>
