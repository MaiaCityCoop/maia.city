<script lang="ts">
	// I-114: the Brain view's other screens, all read only: the log day by day, an agent's
	// questions with the answers given, the quiet hours (upkeep) and their state, and the settings
	// (the opt-in jobs and checks). I-123: dreaming is always on and no setting, so it is not here.
	import { action, op, query } from './data.svelte';
	import * as b from './brain';

	let {
		screen,
		tick = 0,
		onMemory
	}: { screen: b.Screen; tick?: number; onMemory: (id: string) => void } = $props();

	const list = query(async () => {
		void tick;
		const checks =
			screen === 'hours' || screen === 'settings' ? await op<b.Checks>('brain.checks') : null;
		const jobs = screen === 'settings' ? await op<b.Job[]>('brain.jobs') : [];
		const page = screen === 'settings' ? null : await op<b.Page>('brain.list', { kind: screen });
		return { page, checks, jobs };
	});
	let page = $derived(list.value?.page);
	const more = action(async () => {
		const current = page;
		if (!current?.next) return;
		const next = await op<b.Page>('brain.list', { kind: screen, cursor: current.next });
		if (page === current) page = { ...next, items: [...current.items, ...next.items] };
	});
	const error = $derived(list.error ?? more.error);
	const rows = $derived(
		list.value ? b.rowsOf(screen, page?.items ?? [], list.value.checks, list.value.jobs) : []
	);
</script>

{#if error}
	<p class="error" role="alert">{error}</p>
{/if}
<ul class="list card" aria-busy={list.loading || more.busy}>
	{#each rows as r (r.id)}
		<li class="row" class:head={r.head} class:waiting={r.waiting}>
			{#if r.meta}
				<span class="meta text-caption">{r.meta}</span>
			{/if}
			{#if r.open}
				<button type="button" class="link" onclick={() => onMemory(r.open!)}>{r.text}</button>
			{:else}
				<span class="text">{r.text}</span>
			{/if}
		</li>
	{:else}
		{#if list.loading && !list.value}
			<li class="row meta text-caption"><span role="status">Loading…</span></li>
		{:else if !error}
			<li class="row meta text-caption">Nothing here yet.</li>
		{/if}
	{/each}
	{#if page?.next}
		<li>
			<button type="button" disabled={list.loading || more.busy} onclick={() => more.run()}>
				{more.busy ? 'Loading…' : 'More'}
			</button>
		</li>
	{/if}
</ul>
{#if screen === 'questions'}
	<p class="note text-caption">Read only. Answer through your agent.</p>
{:else if screen === 'settings'}
	<p class="note text-caption">
		Dreaming is always on: a Claude session dreams every few hours when something is new. The jobs
		above are read only.
	</p>
{/if}

<style>
	.list {
		list-style: none;
		margin: 0 0 1rem;
		padding: 0.4rem;
	}
	.row {
		display: grid;
		gap: 0.25rem;
		padding: 0.6rem 0.9rem;
	}
	.row.head {
		padding-top: 1rem;
		font-weight: 600;
		color: var(--ink);
	}
	.row.waiting {
		box-shadow: inset 3px 0 var(--amber);
	}
	.meta {
		color: var(--muted);
		text-transform: capitalize;
	}
	.text {
		white-space: pre-wrap;
	}
	.link {
		all: unset;
		cursor: pointer;
		color: var(--navy);
	}
	.note {
		color: var(--muted);
	}
</style>
