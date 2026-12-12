<script lang="ts">
	// I-114: the Brain view's other screens, all read only: the log day by day, an agent's
	// questions with the answers given, the quiet hours (upkeep) and their state, and the settings
	// (the opt-in jobs and checks). I-123: dreaming is always on and no setting, so it is not here.
	import { errorText, op } from './data.svelte';
	import * as b from './brain';

	let {
		screen,
		tick = 0,
		onMemory
	}: { screen: b.Screen; tick?: number; onMemory: (id: string) => void } = $props();

	let items = $state<unknown[]>([]);
	let next = $state<string | null>(null);
	let jobs = $state<b.Job[]>([]);
	let checks = $state<b.Checks | null>(null);
	let error = $state<string | null>(null);
	const fail = (e: unknown) => (error = errorText(e));

	async function load(more = false) {
		if (screen === 'hours' || screen === 'settings') checks = await op<b.Checks>('brain.checks');
		if (screen === 'settings') return void (jobs = await op<b.Job[]>('brain.jobs'));
		const page = await op<b.Page>('brain.list', {
			kind: screen,
			...(more && next ? { cursor: next } : {})
		});
		items = more ? [...items, ...page.items] : page.items;
		next = page.next;
	}
	$effect(() => {
		void tick;
		load().catch(fail);
	});
	const rows = $derived(b.rowsOf(screen, items, checks, jobs));
</script>

{#if error}
	<p class="error" role="alert">{error}</p>
{/if}
<ul class="list card">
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
		<li class="row meta text-caption">Nothing here yet.</li>
	{/each}
	{#if next}
		<li><button type="button" onclick={() => load(true).catch(fail)}>More</button></li>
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
