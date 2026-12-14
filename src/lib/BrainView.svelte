<script lang="ts">
	// I-145: the shared brain as Mnemos's notebook. A rail with the brain's state, its rooms and
	// their counts, and 'Open the mind'; one card with the room's list (for memories: the filter
	// tabs, the order and the count); and a pane beside it with the open memory, its date and
	// words first. On a phone one pane shows at a time. It only reads; agents write the brain through
	// MCP, and nothing here takes input (G-5). Loaded only when opened (its own chunk).
	import { action, op, query, visibleInterval } from './data.svelte';
	import { ago } from './format';
	import BrainDetail from './BrainDetail.svelte';
	import LazyView from './LazyView.svelte';
	import BrainScreens from './BrainScreens.svelte';
	import * as b from './brain';
	import './brain-notebook.css';
	import AsideMeta from './shell/AsideMeta.svelte';
	import AsideNav from './shell/AsideNav.svelte';
	import AsideSection from './shell/AsideSection.svelte';
	import { reveal, useShell } from './shell/slots.svelte';

	let {
		kind,
		memory,
		onKind,
		onMemory
	}: {
		kind: b.Kind | b.Screen;
		memory: string | null;
		onKind: (k: b.Kind | b.Screen) => void;
		onMemory: (id: string | null) => void;
	} = $props();

	let items = $state<b.Item[]>([]);
	let next = $state<string | null>(null);
	let filter = $state<b.Filter>('all');
	let sort = $state<b.Sort>('newest');
	/** I-113: the mind (the memory map), fetched as its own chunk only when opened. */
	let mind = $state(false);

	const screen = $derived(
		(b.SCREENS as readonly string[]).includes(kind) ? (kind as b.Screen) : null
	);
	/** I-114: live refresh: every 20 s while the tab is visible and no further page is open. */
	let tick = $state(0);
	let paged = false;
	visibleInterval(() => {
		if (!paged) tick++;
	}, 20_000);
	const summary = query(() => {
		void tick;
		return op<b.Summary>('brain.summary');
	});
	const s = $derived(summary.value ?? null);

	const list = action(async (more: boolean = false) => {
		if (screen) return;
		paged = more;
		const page = await op<b.Page>(
			'brain.list',
			b.listInput(kind as b.Kind, filter, sort, more ? next : null)
		);
		items = more ? [...items, ...page.items] : page.items;
		next = page.next;
	});
	$effect(() => {
		void tick;
		void list.run();
	});

	const error = $derived(list.error ?? summary.error);
	const shown = $derived(kind === 'notes' ? b.waitingFirst(items as b.Note[]) : items);
	const m = (i: b.Item) => i as b.Memory;
	/** How warm the brain is: 1 just after a memory was kept, cold after two days. */
	const warmth = $derived(
		s?.newest_at ? Math.max(0, 1 - (Date.now() - Date.parse(s.newest_at)) / 172_800_000) : 0
	);
	const upkeep = $derived(b.nextUpkeep(s?.last_cycle_at ?? null));

	// I-196: the rooms, the memory filters and the brain's state are the left aside; an open memory
	// is the right one, and back closes it.
	useShell(() => ({
		left: rail,
		right: memory ? pane : undefined,
		back: memory ? { to: 'brain', onclick: () => onMemory(null) } : undefined
	}));

	$effect(() => {
		if (memory) reveal('right');
	});

	function open(room: b.Room) {
		mind = false;
		onKind(room);
	}
	function step(by: -1 | 1) {
		const at = shown.findIndex((i) => i.id === memory);
		const to = shown[at + by];
		if (to && kind === 'memories') onMemory(to.id);
	}
	function toMind(id: string | null) {
		mind = true;
		if (id) onMemory(id);
	}
	function keys(e: KeyboardEvent) {
		const t = e.target as HTMLElement | null;
		if (!memory || t?.closest('input, textarea') || t?.isContentEditable) return;
		if (e.key === 'Escape') onMemory(null);
		else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			step(e.key === 'ArrowDown' ? 1 : -1);
		}
	}
</script>

<svelte:window onkeydown={keys} />

<div class="notebook" class:reading={memory} aria-busy={!s && !error}>
	<div class="desk">
		<section class="list" aria-label={b.ROOM_LABEL[kind as b.Room]}>
			{#if error}
				<p class="error" role="alert">{error}</p>
			{/if}
			{#if mind}
				<LazyView load={() => import('./BrainGraph.svelte')}>
					{#snippet children(Graph)}
						<Graph {memory} onMemory={(id: string) => onMemory(id)} />
					{/snippet}
				</LazyView>
			{:else if screen}
				{#key screen}
					<BrainScreens {screen} {tick} onMemory={(id) => onMemory(id)} />
				{/key}
			{:else}
				<ul class="rows">
					{#each shown as i (i.id)}
						<li>
							{#if kind === 'memories'}
								<button
									type="button"
									class="rowb"
									aria-current={memory === i.id ? 'true' : undefined}
									onclick={() => onMemory(i.id)}
								>
									<span class="meta">
										{#each b.rowMeta(m(i)) as x, j (x)}
											<span class:k={j > 0}>{x}</span>
										{/each}
									</span>
									<span class="words">{m(i).content}</span>
								</button>
							{:else if kind === 'beliefs'}
								{@const x = i as b.Belief}
								<div class="belief">
									<span class="statement">{x.content}</span>
									<span class="held"><i style:width={b.pct(x.confidence)}></i></span>
									<span class="sign">
										Held at {b.pct(x.confidence)} · revised {x.revisions} times
									</span>
									{#if x.rests_on}
										<button type="button" class="rowb" onclick={() => onMemory(x.rests_on!.id)}>
											<span class="meta"><span>rests on</span></span>
											<span class="words">{x.rests_on.content}</span>
										</button>
									{/if}
								</div>
							{:else}
								{@const x = i as b.Journal & b.Note & b.Handoff}
								<div class="entry" class:waiting={x.waiting}>
									<span class="meta">
										<span>{b.shortDay(x.created_at)}</span>
										<span class="k">{b.by(x)}</span>
										{#if x.kind}
											<span class="k">{x.kind}</span>
										{/if}
										{#if x.mood}
											<span>mood, in its words: {x.mood}</span>
										{/if}
										{#if x.project}
											<span>{x.project}</span>
										{/if}
										{#if x.waiting}
											<span class="k">waiting on you</span>
										{/if}
									</span>
									<span class="text">{x.text}</span>
								</div>
							{/if}
						</li>
					{:else}
						<li class="empty">
							{kind === 'memories' && filter !== 'all'
								? 'Nothing in its memory matches that.'
								: 'Nothing here yet.'}
						</li>
					{/each}
					{#if next}
						<li>
							<button
								type="button"
								class="more"
								disabled={list.busy}
								onclick={() => list.run(true)}
							>
								More
							</button>
						</li>
					{/if}
				</ul>
			{/if}
		</section>
	</div>
</div>

{#snippet rail()}
	<div class="notebook in-aside">
		<AsideNav
			heading="What it holds"
			items={b.ROOMS.map((r) => ({
				key: r,
				label: b.ROOM_LABEL[r],
				count: b.roomCount(s, r) ?? undefined,
				on: kind === r && !mind,
				pick: () => open(r)
			}))}
		/>
		{#if kind === 'memories' && !mind}
			<AsideNav
				heading="Which memories"
				items={b.FILTERS.map((f) => ({
					key: f,
					label: b.FILTER_LABEL[f],
					count: b.filterCount(s, f) ?? undefined,
					on: filter === f,
					pick: () => (filter = f)
				}))}
			/>
			<AsideNav
				heading="Order"
				items={b.SORTS.map((o) => ({
					key: o,
					label: b.SORT_LABEL[o],
					on: sort === o,
					pick: () => (sort = o)
				}))}
			/>
		{/if}
		<AsideSection heading="State">
			<div class="state-line">
				<span class="dot" class:cold={warmth === 0} style:--k={warmth} aria-hidden="true"></span>
				<div class="state">
					{#if s?.newest_at}
						<b>{warmth > 0 ? 'Still warm' : 'Gone cold'}</b> · a memory kept {ago(s.newest_at)} ago
					{:else}
						Reading its memory
					{/if}
				</div>
			</div>
		</AsideSection>
		<AsideMeta
			heading="Upkeep"
			rows={[
				{ label: 'Links', value: s?.links ?? 0 },
				{ label: 'Standing', value: s?.memories.standing ?? 0 },
				{ label: 'Waiting on you', value: s?.notes.waiting ?? 0 },
				{
					label: 'Upkeep',
					value: s?.last_cycle_at
						? `${ago(s.last_cycle_at)} ago${upkeep.overdue ? ', overdue' : ''}`
						: 'has not run yet'
				}
			]}
		/>
		<button
			type="button"
			class="to-mind"
			aria-pressed={mind}
			onclick={() => (mind ? (mind = false) : toMind(null))}
		>
			{mind ? 'Back to the notebook' : 'Open the mind'}
		</button>
	</div>
{/snippet}

{#snippet pane()}
	<div class="notebook in-aside">
		{#key memory}
			<BrainDetail
				id={memory!}
				onClose={() => onMemory(null)}
				onMemory={(id) => onMemory(id)}
				onStep={step}
				onMind={(id) => toMind(id)}
			/>
		{/key}
	</div>
{/snippet}

<style>
	/* a phone: the card runs to the edges; the rooms and an open memory are the shell's drawers */
	@media (max-width: 759px) {
		.notebook {
			display: block;
		}
		.notebook .desk {
			margin: 12px -1.25rem 0;
		}
		.notebook .list {
			border-radius: var(--radius) var(--radius) 0 0;
			padding: 16px 1.25rem 72px;
		}
	}
</style>
