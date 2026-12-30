<script lang="ts">
	// The league's backlog: what people nominated and what we put there ourselves, from submitted
	// to posted, as a board or as a table. Admins only. A card moves by its buttons or by dragging;
	// all else about it is changed through the operations (league.add, league.edit).
	import Button from '../brand/Button.svelte';
	import { action, op, query } from '../data.svelte';
	import Backlog from './Backlog.svelte';
	import BacklogTable from './BacklogTable.svelte';
	import Entry from './Entry.svelte';
	import { type Listed, type Sieve, sift, type Stage } from './backlog';
	import Sift from './Sift.svelte';

	const PAGE = 500;
	/** The whole list, in short: without summaries and notes. */
	async function whole(): Promise<Listed[]> {
		const got: Listed[] = [];
		for (;;) {
			const input = { brief: true, limit: PAGE, cursor: String(got.length) };
			const { nominations } = await op<{ nominations: Listed[] }>('league.nominations', input);
			got.push(...nominations);
			if (nominations.length < PAGE) return got;
		}
	}
	const list = query(whole, { every: 5 * 60_000 });
	const all = $derived(list.value);
	let by = $state<Sieve>({});
	const shown = $derived(all && sift(all, by));
	let view = $state<'board' | 'table'>('board');

	let open = $state<string | null>(null);
	const one = query(async () => {
		if (!open) return undefined;
		return (await op<{ nominations: Listed[] }>('league.nominations', { id: open })).nominations[0];
	});
	/** What is known of it already, until the rest is there. */
	const entry = $derived(one.value?.id === open ? one.value : all?.find((e) => e.id === open));

	const move = action(async (id: string, stage: Stage) => {
		await op('league.edit', { id, stage });
		await list.reload();
	});
</script>

{#if entry}
	<Entry {entry} loading={one.loading} error={one.error} onback={() => (open = null)} />
{:else}
	<div class="top">
		<p class="hint">
			{all && shown ? `${shown.length} of ${all.length} on the list, newest first.` : ''}
		</p>
		<div class="views" role="group" aria-label="How the list is shown">
			<Button small aria-pressed={view === 'board'} onclick={() => (view = 'board')}>Board</Button>
			<Button small aria-pressed={view === 'table'} onclick={() => (view = 'table')}>Table</Button>
		</div>
	</div>
	{#if list.error || move.error}
		<p class="error" role="alert">{list.error ?? move.error}</p>
	{/if}
	{#if all?.length}
		<Sift list={all} bind:by />
	{/if}
	{#if shown && view === 'board'}
		<Backlog list={shown} busy={move.busy} onmove={move.run} onopen={(id) => (open = id)} />
	{:else if shown?.length}
		<BacklogTable list={shown} onopen={(id) => (open = id)} />
	{:else if all}
		<p class="empty">{all.length ? 'Nobody fits.' : 'Nothing has been nominated yet.'}</p>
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
