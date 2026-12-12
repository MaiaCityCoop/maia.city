<script lang="ts">
	// One trace record, the same shape for every kind: a row that opens to its summary and artifacts.
	import { ago } from './format';
	import Icon, { type IconName } from './Icon.svelte';
	import Markdown from './Markdown.svelte';
	import ArtifactChip from './ArtifactChip.svelte';
	import type { Trace } from './intents.svelte';

	let { item: t, now = Date.now() }: { item: Trace; now?: number } = $props();
	let open = $state(false);

	const ICON: Record<string, IconName> = {
		decided: 'proposal',
		tried: 'working',
		rejected: 'x',
		tested: 'flask',
		learned: 'idea',
		blocked: 'stop',
		measured: 'gauge',
		state: 'arrow',
		note: 'note'
	};
	const hasMore = $derived(!!t.summary || t.artifacts.length > 0);
	const when = $derived(
		new Date(t.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
	);
</script>

<li class="item" data-kind={t.kind} data-outcome={t.outcome}>
	<button
		type="button"
		class="row"
		aria-expanded={open}
		disabled={!hasMore}
		onclick={() => (open = !open)}
	>
		<span class="kind"><Icon name={ICON[t.kind] ?? 'note'} size={13} /></span>
		<span class="text">
			<span class="title">{t.title}</span>
			{#if t.description}
				<span class="desc">{t.description}</span>
			{/if}
		</span>
		<span class="side">
			<span class="badges">
				{#if t.outcome !== 'ok'}
					<span class="badge outcome">{t.outcome}</span>
				{/if}
				<span class="badge type">{t.kind}</span>
			</span>
			<span class="meta">
				{#if t.artifacts.length}
					<span class="res">
						<Icon name="link" size={11} />{t.artifacts.length}
					</span>
				{/if}
				<span title={when}>{ago(t.at, now)}</span>
				<span>{t.agent ? `${t.agent} · ${t.actor}` : t.actor}</span>
				<span class="chev" class:open class:hidden={!hasMore}>
					<Icon name="chevron" size={11} />
				</span>
			</span>
		</span>
	</button>
	{#if open}
		<div class="body">
			{#if t.summary}
				<Markdown text={t.summary} />
			{/if}
			{#if t.artifacts.length}
				<div class="chips">
					{#each t.artifacts as r (r.id)}
						<ArtifactChip artifact={r} />
					{/each}
				</div>
			{/if}
			<p class="by">
				{when} ·
				{#if t.agent}
					{t.agent} for
				{/if}{t.actor}{#if t.session}
					· {t.session}
				{/if}
			</p>
		</div>
	{/if}
</li>

<style>
	.item {
		border-bottom: 1px solid var(--line);
	}
	.item:last-child {
		border-bottom: none;
	}
	.row {
		all: unset;
		box-sizing: border-box;
		width: 100%;
		display: grid;
		grid-template-columns: 1.6rem minmax(0, 1fr) auto;
		align-items: start;
		gap: 0.7rem;
		padding: 0.55rem 0.2rem;
		cursor: pointer;
	}
	.row:disabled {
		cursor: default;
	}
	.row:focus-visible {
		outline: 2px solid var(--amber);
		border-radius: 8px;
	}
	.kind {
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--card-2);
		border: 1px solid var(--line);
		color: var(--ink);
	}
	[data-kind='decided'] .kind {
		background: var(--amber);
		border-color: var(--amber);
		color: var(--amber-ink);
	}
	[data-kind='rejected'] .kind,
	[data-kind='blocked'] .kind {
		color: var(--red);
	}
	[data-kind='tested'] .kind,
	[data-kind='learned'] .kind {
		color: var(--green);
	}
	[data-kind='state'] .kind {
		color: var(--muted);
	}
	.text {
		display: grid;
		gap: 0.1rem;
		min-width: 0;
	}
	.title {
		color: var(--ink);
		font-weight: 500;
		font-size: 0.92rem;
		line-height: 1.3;
	}
	.desc {
		color: var(--muted);
		font-size: 0.84rem;
		line-height: 1.35;
	}
	.side {
		display: grid;
		justify-items: end;
		gap: 0.25rem;
	}
	.badges {
		display: flex;
		gap: 0.3rem;
	}
	[data-kind='decided'] .type {
		background: var(--amber);
		border-color: var(--amber);
		color: var(--amber-ink);
	}
	[data-kind='rejected'] .type,
	[data-kind='blocked'] .type {
		color: var(--red);
		border-color: currentColor;
	}
	[data-kind='tested'] .type,
	[data-kind='learned'] .type {
		color: var(--green);
		border-color: currentColor;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.7rem;
		color: var(--muted);
		white-space: nowrap;
	}
	.res {
		display: inline-flex;
		align-items: center;
		gap: 0.15rem;
	}
	[data-outcome='fail'] .outcome {
		border-color: currentColor;
		color: var(--red);
	}
	.chev {
		display: grid;
		transition: transform 0.15s ease;
	}
	.chev.open {
		transform: rotate(90deg);
	}
	.chev.hidden {
		visibility: hidden;
	}
	.body {
		margin: 0 0 0.6rem 2.3rem;
		padding: 0.6rem 0.8rem;
		background: var(--card-2);
		border-radius: var(--radius-sm);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-top: 0.5rem;
	}
	.by {
		margin: 0.5rem 0 0;
		font-size: 0.72rem;
		color: var(--muted);
	}
	@media (max-width: 700px) {
		.row {
			grid-template-columns: 1.6rem minmax(0, 1fr);
		}
		.side {
			grid-column: 2;
			justify-items: start;
		}
	}
</style>
