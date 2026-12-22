<script lang="ts">
	import Card from './brand/Card.svelte';
	import Button from './brand/Button.svelte';
	import { localStamp } from './format';
	// I-127: one story and its posts: what each would say, where, its state and planned time, its
	// link once posted and its failure. The only thing a person does here is approve, one post or
	// all that wait, with buttons (G-5); agents draft and edit through MCP.
	import { action, op, query } from './data.svelte';
	import Markdown from './Markdown.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import * as v from './stories-view';
	import AsideMeta from './shell/AsideMeta.svelte';
	import { useShell } from './shell/slots.svelte';

	let { id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void } =
		$props();

	const page = query(() => op<v.StoryCard>('stories.story', { story: id }));
	const story = $derived(page.value);
	const change = action(async (what: { post: string } | { story: string }) => {
		await op<{ approved: number }>('stories.approve', what);
		await page.reload();
		onChanged();
	});
	const approve = change.run;
	const error = $derived(change.error ?? page.error);
	const busy = $derived(change.busy);
	const waiting = $derived(story ? v.waiting(story.posts) : []);
	const when = (iso: string | null) => (iso ? localStamp(iso) : 'No time set');

	// I-196: the story's title is the top bar; where it stands the right aside.
	useShell(() => ({
		title: story?.title ?? 'Story',
		back: { to: 'stories', onclick: onClose },
		right: story ? facts : undefined
	}));
</script>

<article class="story">
	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}
	{#if story}
		<Card>
			<ProgressBar
				value={v.line(story)}
				label={`${story.progress.done} of ${story.progress.total} posts past ${v.COLUMN_LABEL[story.column]}`}
			/>
			{#if story.body}
				<Markdown text={story.body} />
			{/if}
		</Card>

		{#if waiting.length > 1}
			<Button small disabled={busy} onclick={() => approve({ story: id })}>
				Approve all {waiting.length}
			</Button>
		{/if}

		<ul class="posts">
			{#each story.posts as p (p.id)}
				<Card as="li" class={{ dropped: p.state === 'dropped' }} data-state={p.state}>
					<p class="eyebrow">{p.platform} · {p.type} · {v.STATE_LABEL[p.state]}</p>
					<p class="preview">{v.preview(p)}</p>
					{#if p.content.parts && p.content.parts.length > 1}
						<ol class="parts">
							{#each p.content.parts.slice(1) as part, i (i)}
								<li>{part}</li>
							{/each}
						</ol>
					{/if}
					<p class="meta text-sm">{when(p.scheduled_at)}</p>
					{#if p.url}
						<a class="link text-sm" href={p.url} target="_blank" rel="noopener noreferrer"
							>Open the post</a
						>
					{/if}
					{#if p.error}
						<p class="error">{p.error}</p>
					{/if}
					{#if p.state === 'review'}
						<Button small disabled={busy} onclick={() => approve({ post: p.id })}> Approve </Button>
					{/if}
				</Card>
			{:else}
				<li class="meta text-sm">No posts derived yet.</li>
			{/each}
		</ul>
	{:else if !error}
		<p role="status">Loading…</p>
	{/if}
</article>

{#snippet facts()}
	{#if story}
		<AsideMeta
			heading="Story"
			rows={[
				{ label: 'Column', value: v.COLUMN_LABEL[story.column] },
				{ label: 'Posts', value: `${story.progress.done} of ${story.progress.total} past it` }
			]}
		/>
	{/if}
{/snippet}

<style>
	.story {
		width: min(47rem, 100%);
		margin: 0 auto;
		display: grid;
		gap: var(--card-gap);
		justify-items: stretch;
	}
	.posts {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--card-gap);
	}
	.story :global(.progress) {
		margin-bottom: var(--space-3);
	}
	.preview {
		margin: 0.2rem 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.parts {
		margin: 0.2rem 0;
		padding-left: 1.2rem;
		overflow-wrap: anywhere;
	}
	.meta {
		margin: 0.2rem 0;
		color: var(--ink-2);
	}
	.link {
		display: inline-block;
		margin: 0.2rem 0;
	}
	.posts :global(.dropped) {
		opacity: 0.55;
	}
	.eyebrow {
		margin: 0;
	}
</style>
