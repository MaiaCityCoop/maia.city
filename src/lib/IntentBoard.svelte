<script lang="ts">
	import './board.css';
	import { action, allPages, visibleInterval } from './data.svelte';
	import { ago, short, localTime } from './format';
	import { onMount } from 'svelte';
	import Icon from './Icon.svelte';
	import SignPolicy from './SignPolicy.svelte';
	import SignRelease from './SignRelease.svelte';
	import StartBrake from './StartBrake.svelte';
	import TaskLine from './TaskLine.svelte';
	import { Board } from './intents.svelte';
	import Question from './Question.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import { progress, type Counts } from './progress';
	import {
		activity,
		COLUMN_HINT,
		COLUMN_LABEL,
		COLUMNS,
		columnOf,
		STATE_HINT,
		type Column
	} from './stages';
	import { waitingReason, waitText } from '../../api/shared';

	let { onOpen }: { onOpen: (name: string) => void } = $props();

	const NONE: Counts = { gates: 0, green: 0, todos: 0, done: 0 };

	const board = new Board();
	const decisions = $derived(
		board.intents
			.filter((i) => i.needs_decision)
			.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.seq - a.seq)
	);
	const connect = action(async () => board.start());
	let now = $state(Date.now());
	visibleInterval(() => {
		now = Date.now();
	}, 30_000);

	/** I-70: Live folds into a narrow strip; collapsed unless this browser remembers it open. */
	const LIVE_KEY = 'maia.board.live';
	let liveOpen = $state(false);
	const setLive = (open: boolean) => {
		liveOpen = open;
		localStorage.setItem(LIVE_KEY, open ? 'open' : 'closed');
	};

	/** Closed work, kept as history: read when its strip is opened, never part of the live feed. */
	type Archived = { id: string; name: string; title: string; state_since: string };
	let archive = $state<Archived[] | null>(null);
	let archiveOpen = $state(false);
	const readArchive = action(async () => {
		const rows = await allPages<Archived>('intent.list', { archived: true });
		archive = rows.sort((a, b) => Date.parse(b.state_since) - Date.parse(a.state_since));
	});
	const setArchive = (open: boolean) => {
		archiveOpen = open;
		if (open) void readArchive.run();
	};

	/** I-291: the intents the pending release's review shows as its own cards. */
	let carried = $state<string[]>([]);

	const groups = $derived.by(() =>
		Object.groupBy(board.intents, (i) => columnOf(i, !!board.claimOf(i.id, now)))
	);
	const inColumn = (col: Column) => groups[col] ?? [];

	onMount(() => {
		liveOpen = localStorage.getItem(LIVE_KEY) === 'open';
		void connect.run();
		return () => board.stop();
	});
</script>

<div class="intents">
	{#if board.error || connect.error}
		<p class="error" role="alert">{board.error ?? connect.error}</p>
	{/if}

	{#if board.status === 'live'}
		<StartBrake brake={board.brake} waiting={board.waiting} {now} />
	{/if}

	{#if board.status === 'live' && decisions.length}
		<section class="decisions" aria-label="Waiting for a person">
			<h3 class="eyebrow">Waiting for a person</h3>
			<ul>
				{#each decisions as d (d.id)}
					<li>
						<button type="button" class="decision-link" onclick={() => onOpen('I-' + d.seq)}>
							{`I-${d.seq}`}: {d.needs_decision}
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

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

					{#if s === 'proposal'}
						<div class="sign-row">
							<SignPolicy />
							<SignRelease
								bind:carried
								deploying={board.intents.some((i) => i.phase === 'deploying')}
								{onOpen}
								revision={inColumn(s)
									.map((i) => `${i.id}-${i.updated_at}`)
									.join(',')}
							/>
						</div>
					{/if}
					{#each inColumn(s).filter((i) => s !== 'proposal' || !carried.includes(i.id)) as i (i.id)}
						{@const c = s === 'live' ? undefined : board.claimOf(i.id, now)}
						{@const status = activity(i, !!c)}
						<button
							type="button"
							class="card"
							data-revision={i.revision_state}
							aria-label={`Open I-${i.seq} ${i.title}`}
							onclick={() => onOpen(`I-${i.seq}`)}
						>
							<span class="eyebrow"
								>I-{i.seq} ·
								{i.verified_snapshot
									? `S-${i.verified_snapshot}`
									: i.revision_head
										? short(i.revision_head)
										: ago(i.state_since, now)}</span
							>
							<span class="title">{i.title}</span>
							{#if status}
								<span class="claim text-compact">{status}</span>
							{/if}
							{#if board.status === 'live' &&
								!i.phase &&
								i.pr_number &&
								(i.state === 'defined' || i.state === 'working')}
								<span class="claim text-compact">
									{waitingReason(board.prs[i.pr_number], i.needs_decision)}
								</span>
							{/if}
							{#if i.waits?.length}
								<span class="claim text-compact" title="Its work starts when these land (I-260)">
									waits for {waitText(i.waits)}
								</span>
							{/if}
							{#if board.tasks[i.id]}
								<TaskLine task={board.tasks[i.id]!} {now} />
							{:else if i.delegate_to && !c}
								<span class="claim text-compact">
									delegated to {i.delegate_to === 'claude' ? 'Claude' : i.delegate_to}
								</span>
							{/if}
							{#if c}
								<span class="claim text-compact" title={`Lease until ${localTime(c.expires_at)}`}>
									{c.agent ?? c.actor} · {ago(c.claimed_at, now)}
								</span>
							{/if}
							{#if i.pr_number}
								<span class="foot text-foot">PR #{i.pr_number}</span>
							{/if}

							<ProgressBar class="bar" value={progress(i.progress ?? NONE)} />
						</button>
						{#if i.needs_decision && board.questions[i.id]}
							{#key board.questions[i.id]!.id}
								<Question intent={i.id} asked={board.questions[i.id]!} {now} />
							{/key}
						{/if}
					{/each}
				{/if}
			</section>
		{/each}
		<section class="column" class:shelf={!archiveOpen} data-state="archived" aria-label="Archive">
			{#if archiveOpen}
				<header title={STATE_HINT.archived}>
					<span class="icon"><Icon name="archived" size={15} /></span>
					<h3 class="eyebrow">Archive</h3>
					<span class="n">{archive?.length ?? ''}</span>
					<button
						type="button"
						class="fold"
						aria-expanded="true"
						aria-label="Collapse the Archive"
						onclick={() => setArchive(false)}
					>
						<Icon name="back" size={13} />
					</button>
				</header>
				{#if readArchive.error}
					<p class="error" role="alert">{readArchive.error}</p>
				{/if}
				{#each archive ?? [] as i (i.id)}
					<button type="button" class="card" onclick={() => onOpen(i.name)}>
						<span class="eyebrow">{i.name} · {ago(i.state_since, now)}</span>
						<span class="title">{i.title}</span>
					</button>
				{/each}
			{:else}
				<button
					type="button"
					class="strip"
					aria-expanded="false"
					title={`${STATE_HINT.archived} Click to show.`}
					onclick={() => setArchive(true)}
				>
					<span class="icon"><Icon name="archived" size={15} /></span>
					<span class="eyebrow">Archive</span>
				</button>
			{/if}
		</section>
	</div>
</div>

<style>
	.decisions {
		border: 1px solid var(--red);
		border-radius: var(--radius-notice);
		padding: 0.6rem 0.9rem;
		margin-bottom: 0.8rem;
	}
	.decisions ul {
		margin: 0.3rem 0 0;
		padding: 0;
		list-style: none;
	}
	.claim {
		color: var(--amber-ink);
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
		grid-template-columns: repeat(5, minmax(150px, 1fr));
		grid-auto-flow: column;
		grid-auto-columns: minmax(150px, 1fr);
		align-items: stretch;
		overflow-x: auto;
		overflow-y: hidden;
		padding-bottom: 0.4rem;
	}
	.column {
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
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
		background: var(--card);
		flex-wrap: wrap;
	}
	/* I-70: a collapsed Live column takes a narrow strip, its name and count read top to bottom. */
	.board:has(> .collapsed) {
		grid-template-columns: repeat(4, minmax(150px, 1fr)) 2.4rem;
	}
	/* The Archive follows the five columns: a strip until opened. */
	.board:has(> .shelf) {
		grid-auto-columns: 2.4rem;
	}
	.column:is(.collapsed, .shelf) {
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
	}
	.card {
		display: flex;
		flex-direction: column;
		padding: 0.35rem 0.5rem;
		margin-bottom: 0.25rem;
		transition:
			transform 0.15s ease,
			box-shadow 0.15s ease;
	}
	.card:hover {
		transform: translateY(-1px);
	}
	.card .eyebrow {
		margin: 0 0 0.1rem;
	}
	.title {
		margin: 0;
		font-weight: 400;
		/* I-70: at most two lines. */
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.foot {
		margin-top: 0.2rem;
		color: var(--muted);
	}
	/* I-87: a thin line under the card, filled as far as gates and todos are reached. */
	.card :global(.bar) {
		margin-top: 0.35rem;
	}
	@media (max-width: 760px) {
		.board:not(:has(> .shelf)) {
			grid-auto-columns: 85vw;
		}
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
