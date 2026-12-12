<script lang="ts">
	// Read-only but for one button: agents write through the MCP; people read, and sign the
	// Proposal column for live (I-11).
	import { errorText, op } from './data.svelte';
	import { ago } from './format';
	import { onDestroy, onMount } from 'svelte';
	import Icon from './Icon.svelte';
	import SignRelease from './SignRelease.svelte';
	import { Board } from './intents.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import { progress, type Counts } from './progress';
	import { COLUMN_HINT, COLUMN_LABEL, COLUMNS, columnOf, type Column } from './stages';
	import { waitingReason } from '../../api/shared';

	let { onOpen }: { onOpen: (name: string) => void } = $props();

	/** I-56: what waits for a person, asked here instead of in a chat. */
	type Decisions = { intents: { id: string; name: string; title: string; question: string }[] };
	let decisions = $state<Decisions>({ intents: [] });
	/** I-87: each card's progress (gates and todos together). I-61, I-220: what each open PR
	 * waits on comes live from the board (board.prs), pushed as GitHub's webhook reports it. */
	let counts = $state<Record<string, Counts>>({});
	/** I-260: what each unlanded intent still waits for (its needs), by id. */
	let waits = $state<Record<string, string>>({});
	/** Asks an op and keeps its answer; a failed ask keeps the last one. Both share the tick. */
	const into = <T>(name: string, keep: (v: T) => void) => op<T>(name).then(keep, () => {});
	const loadAll = () => {
		into<Decisions>('decision.list', (d) => (decisions = d));
		into<Record<string, Counts>>('intent.progress', (c) => (counts = c));
		into<Record<string, string>>('intent.waits', (w) => (waits = w));
	};
	const NONE: Counts = { gates: 0, green: 0, todos: 0, done: 0 };

	const board = new Board();
	let error = $state<string | null>(null);
	let now = $state(Date.now());
	const tick = setInterval(() => {
		now = Date.now();
		loadAll();
	}, 30_000);

	/** I-70: Live folds into a narrow strip; collapsed unless this browser remembers it open. */
	const LIVE_KEY = 'maia.board.live';
	let liveOpen = $state(false);
	const setLive = (open: boolean) => {
		liveOpen = open;
		localStorage.setItem(LIVE_KEY, open ? 'open' : 'closed');
	};

	/** I-291: the intents the pending release's review shows as its own cards. */
	let carried = $state<string[]>([]);

	const groups = $derived.by(() =>
		Object.groupBy(board.intents, (i) => columnOf(i, !!board.claimOf(i.id, now)))
	);
	const inColumn = (col: Column) => groups[col] ?? [];

	onMount(() => {
		liveOpen = localStorage.getItem(LIVE_KEY) === 'open';
		loadAll();
		try {
			board.start();
		} catch (e) {
			error = errorText(e);
		}
	});
	onDestroy(() => {
		board.stop();
		clearInterval(tick);
	});
</script>

<!-- I-48: the board fills the viewport; each column scrolls on its own, never the page.
     I-57: no page header or counters; the columns run to the bottom.
     I-80: no stage strip either; each column's header names its stage and count. The sync state
     stays readable as data-status on each column, without a visible dot. -->
<div class="intents">
	{#if board.error || error}
		<p class="error" role="alert">{board.error ?? error}</p>
	{/if}

	{#if decisions.intents.length}
		<section class="decisions" aria-label="Waiting for a person">
			<h3 class="eyebrow">Waiting for a person</h3>
			<ul>
				{#each decisions.intents as d (d.id)}
					<li>
						<button type="button" class="link" onclick={() => onOpen(d.name)}>
							{d.name}: {d.question}
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- I-70: Live folds into a narrow strip with its name and count set vertically. -->
	<div class="board">
		{#each COLUMNS as s (s)}
			<section
				class="column"
				class:collapsed={s === 'live' && !liveOpen}
				data-state={s}
				data-status={board.status}
				aria-busy={board.status === 'connecting'}
				aria-label={COLUMN_LABEL[s]}
			>
				{#if s === 'live' && !liveOpen}
					<button
						type="button"
						class="strip"
						aria-expanded={false}
						title={`${COLUMN_HINT[s]} Click to show.`}
						onclick={() => setLive(true)}
					>
						<span class="icon"><Icon name={s} size={15} /></span>
						<span class="eyebrow">{COLUMN_LABEL[s]}</span>
						<span class="n">{inColumn(s).length}</span>
					</button>
				{:else}
					<header title={COLUMN_HINT[s]}>
						<span class="icon"><Icon name={s} size={15} /></span>
						<h3 class="eyebrow">{COLUMN_LABEL[s]}</h3>
						<span class="n">{inColumn(s).length}</span>
						{#if s === 'live'}
							<button
								type="button"
								class="fold"
								aria-expanded={true}
								aria-label="Collapse the Live column"
								title="Collapse"
								onclick={() => setLive(false)}
							>
								<Icon name="back" size={13} />
							</button>
						{/if}
					</header>
					<!-- I-77: the sign button spans the column, between its title and its cards. -->
					{#if s === 'proposal'}
						<div class="sign-row">
							<SignRelease bind:carried {onOpen} />
						</div>
					{/if}
					{#each inColumn(s).filter(
						(i) => i.state !== 'proposal' || !carried.includes(i.id)
					) as i (i.id)}
						{@const c = board.claimOf(i.id, now)}
						<button
							type="button"
							class="card"
							aria-label={`Open I-${i.seq} ${i.title}`}
							onclick={() => onOpen(`I-${i.seq}`)}
						>
							<span class="eyebrow">I-{i.seq} · {ago(i.state_since, now)}</span>
							<span class="title">{i.title}</span>
							{#if i.state === 'shipping'}
								<span class="claim">Signed · deploying</span>
							{:else if i.state === 'idea' && c}
								<span class="claim">Defining</span>
							{:else if i.state === 'defined'}
								<span class="claim">Defined</span>
							{:else if i.state === 'merged' && i.next_at}
								<span
									class="claim"
									title="On next; it moves to Ready to sign once next's checks pass"
								>
									being checked on next · {ago(i.next_at, now)}
								</span>
							{/if}
							{#if i.queued_at}
								<span class="claim" title="GitHub's merge queue is testing its PR on top of main">
									queued to merge · {ago(i.queued_at, now)}
								</span>
							{/if}
							{#if i.needs_decision}
								<span class="decision" title="Waits for a person's decision (intent.decide)">
									<Icon name="stop" size={12} /> Needs a decision: {i.needs_decision}
								</span>
							{/if}
							{#if i.pr_number && (i.state === 'defined' || i.state === 'working')}
								<span class="claim">
									{waitingReason(board.prs[i.pr_number], i.needs_decision)}
								</span>
							{/if}
							{#if waits[i.id]}
								<span class="claim" title="Its work starts when these land (I-260)">
									waits for {waits[i.id]}
								</span>
							{/if}
							{#if i.delegate_to && !c}
								<span class="claim">
									delegated to {i.delegate_to === 'claude' ? 'Claude' : i.delegate_to}
								</span>
							{/if}
							{#if c}
								<span
									class="claim"
									title={`Lease until ${new Date(c.expires_at).toLocaleTimeString()}`}
								>
									{c.agent ?? c.actor} · {ago(c.claimed_at, now)}
								</span>
							{/if}
							{#if i.pr_number}
								<span class="foot">PR #{i.pr_number}</span>
							{/if}
							<!-- I-87: gates and todos reached, the same number as the detail circle. -->
							<ProgressBar class="bar" value={progress(counts[i.id] ?? NONE)} />
						</button>
					{/each}
				{/if}
			</section>
		{/each}
	</div>
</div>

<style>
	.decisions {
		border: 1px solid var(--red);
		border-radius: 0.6rem;
		padding: 0.6rem 0.9rem;
		margin-bottom: 0.8rem;
	}
	.decisions ul {
		margin: 0.3rem 0 0;
		padding: 0;
		list-style: none;
	}
	.decisions .link {
		all: unset;
		cursor: pointer;
		font-size: 0.85rem;
		color: var(--ink);
	}
	.decision {
		display: flex;
		gap: 0.3rem;
		align-items: baseline;
		font-size: 0.78rem;
		color: var(--red);
	}
	.claim {
		font-size: 0.78rem;
		color: var(--amber-ink);
	}
	.error {
		color: var(--red);
	}

	.intents {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.board {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: repeat(5, minmax(150px, 1fr));
		gap: 0.45rem;
		align-items: stretch;
		overflow-x: auto;
		overflow-y: hidden;
		padding-bottom: 0.4rem;
	}
	.column {
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		background: var(--card);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		padding: 0 0.4rem;
		/* I-57: the column runs to the bottom of the screen; its last card scrolls clear of the nav pill. */
		padding-bottom: 6rem;
	}
	.sign-row {
		margin: 0 0.25rem 0.6rem;
	}
	.column header {
		position: sticky;
		top: 0;
		z-index: var(--z-raised);
		padding-top: 0.5rem;
		background: var(--card);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem;
		margin: 0 0.25rem 0.45rem;
		color: var(--ink);
	}
	.column h3 {
		margin: 0;
		flex: 1;
		font-size: 0.64rem;
	}
	/* I-70: a collapsed Live column takes a narrow strip, its name and count read top to bottom. */
	.board:has(> .collapsed) {
		grid-template-columns: repeat(4, minmax(150px, 1fr)) 2.4rem;
	}
	.column.collapsed {
		padding: 0;
	}
	.strip {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.6rem 0;
		writing-mode: vertical-rl;
		color: var(--ink);
	}
	.strip:hover {
		background: var(--card-2);
	}
	.strip:focus-visible {
		outline: 2px solid var(--amber);
		outline-offset: -2px;
	}
	.strip .eyebrow {
		margin: 0;
		font-size: 0.64rem;
	}
	.fold {
		all: unset;
		cursor: pointer;
		display: grid;
		place-items: center;
		color: var(--muted);
		transform: scaleX(-1);
	}
	.fold:hover {
		color: var(--ink);
	}
	.n {
		font-family: var(--serif);
		font-size: 1.05rem;
		color: var(--ink);
	}
	.card {
		all: unset;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		width: 100%;
		cursor: pointer;
		background: var(--card-2);
		border-radius: var(--radius-sm);
		padding: 0.35rem 0.5rem;
		margin-bottom: 0.25rem;
		box-shadow: 0 1px 2px color-mix(in srgb, var(--ink) 5%, transparent);
		transition:
			transform 0.15s ease,
			box-shadow 0.15s ease;
	}
	.card:hover {
		transform: translateY(-1px);
		box-shadow: var(--shadow);
	}
	.card:focus-visible {
		outline: 2px solid var(--amber);
		outline-offset: 2px;
	}
	.card .eyebrow {
		margin: 0 0 0.1rem;
		font-size: 0.6rem;
	}
	.title {
		margin: 0;
		font-family: var(--serif);
		font-weight: 400;
		font-size: 0.92rem;
		line-height: 1.2;
		color: var(--ink);
		/* I-70: at most two lines. */
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.foot {
		margin-top: 0.2rem;
		font-size: 0.66rem;
		color: var(--muted);
	}
	/* I-87: a thin line under the card, filled as far as gates and todos are reached. */
	.card :global(.bar) {
		margin-top: 0.35rem;
	}
	@media (max-width: 760px) {
		.board {
			grid-template-columns: repeat(5, 85vw);
			scroll-snap-type: x mandatory;
			padding-bottom: 0.75rem;
		}
		.board:has(> .collapsed) {
			grid-template-columns: repeat(4, 85vw) 2.4rem;
		}
		/* I-293: the board clips below its padding, so the shadow must fade out inside it. */
		.column {
			scroll-snap-align: start;
			box-shadow: var(--shadow-close);
		}
	}
</style>
