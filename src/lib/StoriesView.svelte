<script lang="ts">
	// I-127: the Stories view (named so in I-139), read only but for approving. Stories run through the columns of
	// their least advanced post (I-125); agents draft through MCP, a person approves on a story's
	// page. Loaded as its own chunk when opened.
	import { op, query } from './data.svelte';
	import { ago } from './format';
	import StoryPage from './StoryPage.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import { COLUMNS } from '../../api/shared';
	import * as v from './stories-view';

	let { story, onStory }: { story: string | null; onStory: (id: string | null) => void } = $props();

	let now = $state(Date.now());
	const list = query(
		() => {
			now = Date.now();
			return op<{ stories: v.StoryCard[] }>('stories.stories');
		},
		{ every: 20_000 }
	);
	const cols = $derived(v.byColumn(list.value?.stories ?? []));
	const error = $derived(list.error);
</script>

{#if story}
	{#key story}
		<StoryPage id={story} onClose={() => onStory(null)} onChanged={list.reload} />
	{/key}
{:else}
	<div class="content">
		{#if error}
			<p class="error" role="alert">{error}</p>
		{/if}
		{#if !list.value && list.loading}
			<p class="empty" role="status">Loading stories…</p>
		{:else if list.value?.stories.length === 0 && !error}
			<p class="empty">No stories yet.</p>
		{/if}
		<div class="board" aria-busy={list.loading}>
			{#each COLUMNS as c (c)}
				<section class="column panel" data-column={c} aria-label={v.COLUMN_LABEL[c]}>
					<header title={v.COLUMN_HINT[c]}>
						<h3 class="eyebrow">{v.COLUMN_LABEL[c]}</h3>
						<span class="n">{list.value ? cols[c].length : '—'}</span>
					</header>
					{#each cols[c] as s (s.id)}
						<button
							type="button"
							class="story"
							aria-label={`Open the story ${s.title}`}
							onclick={() => onStory(s.id)}
						>
							<span class="eyebrow">{v.postCount(s)} · {ago(s.updated_at, now)}</span>
							<span class="title">{s.title}</span>
							{#if s.failed}
								<span class="failed text-xs">{v.failures(s)}</span>
							{/if}
							<ProgressBar
								class="bar"
								value={v.line(s)}
								label={`${s.progress.done} of ${s.progress.total} posts past ${v.COLUMN_LABEL[c]}`}
							/>
						</button>
					{/each}
				</section>
			{/each}
		</div>
	</div>
{/if}

<style>
	.board {
		display: grid;
		grid-template-columns: repeat(6, minmax(150px, 1fr));
		gap: var(--space-3);
		overflow-x: auto;
		align-items: start;
		padding-bottom: 0.4rem;
	}
	.column {
		padding: var(--space-3);
		min-height: 12rem;
	}
	.story {
		display: grid;
		width: 100%;
		gap: 0.1rem;
		padding: var(--space-3);
		margin-bottom: var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--paper);
	}
	header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: var(--space-2);
	}
	header h3 {
		margin: 0;
	}
	.story .eyebrow {
		margin: 0;
	}
	.title {
		font-family: var(--heading);
		font-weight: 600;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.failed {
		color: var(--serious);
	}
	.story :global(.bar) {
		margin-top: 0.25rem;
	}
	@media (max-width: 760px) {
		.board {
			grid-template-columns: repeat(6, 85vw);
			scroll-snap-type: x mandatory;
		}
		.column {
			scroll-snap-align: start;
		}
	}
</style>
