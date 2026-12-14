<script lang="ts">
	// I-467: the checks a release changes, above the button that signs them. Security comes first and
	// stays open; nothing here can be hidden by the number of changes.
	import {
		difference,
		facts,
		guarded,
		heading,
		headlines,
		inOrder,
		losses,
		oldSays,
		rewritten,
		titleOf,
		weaker,
		type CheckChange
	} from './check-card';
	import { op, query } from './data.svelte';

	let { checks }: { checks: CheckChange[] } = $props();
	let opened = $state<Record<string, boolean>>({});
	const text = async (hash?: string) =>
		hash ? (await op<{ text: string }>('blob.text', { hash })).text : '';
	const sources = query(async () => {
		const wanted = checks.filter((c) => guarded(c) || rewritten(c) || opened[c.id]);
		const read = await Promise.all(
			wanted.map(async (c) => {
				const [before, after] = await Promise.all([text(c.before?.source), text(c.after?.source)]);
				const lost = rewritten(c) ? losses(before, after) : [];
				return [c.id, { lines: difference(before, after), lost }] as const;
			})
		);
		return Object.fromEntries(read);
	});
	const lost = $derived(
		Object.fromEntries(Object.entries(sources.value ?? {}).map(([id, s]) => [id, s.lost]))
	);
	const top = $derived(headlines(checks, lost));
</script>

<section class="radius-tile text-caption" aria-label="Checks this release changes">
	<strong>{top.all}</strong>
	{#each top.weak as line (line)}
		<div class="loud">{line}</div>
	{/each}
	<ul>
		{#each inOrder(checks, lost) as c (c.id)}
			{@const says = oldSays(c)}
			<li>
				<b class:loud={!!weaker(c, lost) || guarded(c)}>
					{guarded(c) ? 'Security: ' : ''}{heading(c)}
				</b>
				<div>{titleOf(c)}</div>
				{#each facts(c) as line (line)}
					<div class="meta">{line}</div>
				{/each}
				{#if c.loosens && c.after}
					<div class="loud">Allows more than before</div>
				{/if}
				{#if says}
					<div class:loud={says.failed}>{says.text}</div>
				{/if}
				{#if lost[c.id]?.length}
					<div class="loud">Now {lost[c.id].join(', ')}</div>
				{/if}
				{#if guarded(c) || lost[c.id]?.length || (rewritten(c) && sources.error)}
					{@render source(c)}
				{:else}
					<details ontoggle={(e) => (opened[c.id] ||= e.currentTarget.open)}>
						<summary>Show what changes in the check</summary>
						{@render source(c)}
					</details>
				{/if}
			</li>
		{/each}
	</ul>
</section>
{#snippet source(c: CheckChange)}
	{@const lines = sources.value?.[c.id]?.lines}
	{#if sources.error}
		<p role="alert" class="loud">The source could not be read: {sources.error}</p>
	{:else if !lines}
		<p role="status" class="meta">Reading the source</p>
	{:else}
		<pre class="text-tiny">{#each lines as line, n (n)}<span class={line.kind}
					>{line.kind === 'gone' ? '- ' : line.kind === 'new' ? '+ ' : '  '}{line.text}
</span>{/each}</pre>
	{/if}
{/snippet}

<style>
	section {
		margin-top: 0.35rem;
		padding: 0.45rem 0.6rem;
		background: var(--card);
		box-shadow: var(--shadow);
		overflow-wrap: anywhere;
		min-width: 0;
	}
	ul {
		list-style: none;
		margin: 0.4rem 0 0;
		padding: 0;
	}
	li {
		border-top: 1px solid var(--line);
		padding: 0.4rem 0;
	}
	.meta,
	summary,
	.skip {
		color: var(--muted);
	}
	summary {
		cursor: pointer;
	}
	.loud,
	.gone {
		color: var(--red);
	}
	.loud,
	.new {
		font-weight: 700;
	}
	pre {
		margin: 0.3rem 0 0;
		max-height: 16rem;
		overflow-y: auto;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
