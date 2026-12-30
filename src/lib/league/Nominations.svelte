<script lang="ts">
	// The league's backlog: what people nominated and what we put there ourselves, from submitted
	// to posted, as a board or as a table. Admins only. A card moves by its buttons or by dragging;
	// all else about it is changed through the operations (league.add, league.edit).
	import Button from '../brand/Button.svelte';
	import { action, op, query } from '../data.svelte';
	import Backlog from './Backlog.svelte';
	import BacklogTable from './BacklogTable.svelte';
	import Entry from './Entry.svelte';
	import type { Listed, Stage } from './backlog';

	const list = query(() => op<{ nominations: Listed[] }>('league.nominations', { limit: 500 }), {
		every: 60_000
	});
	const all = $derived(list.value?.nominations);
	let view = $state<'board' | 'table'>('board');

	let open = $state<string | null>(null);
	const entry = $derived(all?.find((e) => e.id === open));

	const move = action(async (id: string, stage: Stage) => {
		await op('league.edit', { id, stage });
		await list.reload();
	});
</script>

{#if entry}
	<Entry {entry} onback={() => (open = null)} />
{:else}
	<div class="top">
		<p class="hint">{all ? `${all.length} on the list, newest first.` : ''}</p>
		<div class="views" role="group" aria-label="How the list is shown">
			<Button small aria-pressed={view === 'board'} onclick={() => (view = 'board')}>Board</Button>
			<Button small aria-pressed={view === 'table'} onclick={() => (view = 'table')}>Table</Button>
		</div>
	</div>
	{#if list.error || move.error}
		<p class="error" role="alert">{list.error ?? move.error}</p>
	{/if}
	{#if all && view === 'board'}
		<Backlog list={all} busy={move.busy} onmove={move.run} onopen={(id) => (open = id)} />
	{:else if all?.length}
		<BacklogTable list={all} onopen={(id) => (open = id)} />
	{:else if all}
		<p class="empty">Nothing has been nominated yet.</p>
	{:else if !list.error}
		<p class="empty" role="status">Loading…</p>
	{/if}
{/if}

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}
	.top p {
		margin: 0;
	}
	.views {
		display: flex;
		gap: var(--space-3);
	}
</style>
