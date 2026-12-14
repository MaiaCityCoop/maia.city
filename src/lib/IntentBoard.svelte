<script lang="ts">
	import './board.css';
	import { cardStatus } from './card-status';
	import { action, allPages, visibleInterval } from './data.svelte';
	import { ago, localTime } from './format';
	import { onMount } from 'svelte';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import Needs from './Needs.svelte';
	import SignPolicy from './SignPolicy.svelte';
	import SignRelease from './SignRelease.svelte';
	import StartBrake from './StartBrake.svelte';
	import { Board, REPO } from './intents.svelte';
	import Question from './Question.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import ReviewBadge from './ReviewBadge.svelte';
	import { progress, type Counts } from './progress';
	import {
		askingFirst,
		cardDetail,
		COLUMN_HINT,
		COLUMN_LABEL,
		COLUMNS,
		columnOf,
		delegateName,
		prBadge,
		STATE_HINT,
		taskBadge,
		workerName,
		type Column
	} from './stages';
	import { nextStep, waitingReason, waitText } from '../../api/shared';

	let { onOpen }: { onOpen: (name: string) => void } = $props();
	const NONE: Counts = { gates: 0, green: 0, todos: 0, done: 0 };
	const board = new Board();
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

	/** The card whose question is open for an answer. */
	let answering = $state<string | null>(null);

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
	const inColumn = (col: Column) => askingFirst(groups[col] ?? []);
	/**
	 * I-478: a proposal the release carries has no card of its own (I-291). When it asks a person,
	 * its Decide stands first in the column, above the release card, so the question is never drawn nowhere.
	 */
	const carriedAsking = $derived(
		board.status === 'live'
			? inColumn('proposal').filter((i) => i.needs_decision && carried.includes(i.id))
			: []
	);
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
						{#each carriedAsking as i (i.id)}
							{@const question = board.questions[i.id]}
							<div class="carried-asks">
								<Badge
									icon="question"
									text="Decide"
									tone="bad"
									onclick={question && (() => (answering = answering === i.id ? null : i.id))}
									label="Needs a decision: {i.needs_decision}"
								/>
								<button type="button" class="link" onclick={() => onOpen(`I-${i.seq}`)}>
									I-{i.seq} {i.title}
								</button>
							</div>
							{#if question && answering === i.id}
								{#key question.id}
									<Question intent={i.id} asked={question} {now} />
								{/key}
							{/if}
						{/each}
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
						{@const status = cardStatus(i, !!c, now, !!board.tasks[i.id])}
						{@const facts = i.pr_number ? board.prs[i.pr_number] : undefined}
						{@const question = board.questions[i.id]}
						{@const asks = board.status === 'live' && i.needs_decision}
						{@const review = i.reviewing ? board.reviews[i.id] : undefined}
						{@const given = board.tasks[i.id] && taskBadge(board.tasks[i.id]!, now, !!c)}
						{@const task = review && board.tasks[i.id]?.ready ? null : given}
						{@const open =
							!i.phase && !i.reviewing && (i.state === 'defined' || i.state === 'working')}
						{@const pr =
							board.status === 'live' && open && i.pr_number
								? prBadge(waitingReason(facts, null), facts, now)
								: null}
						<div class="card" data-revision={i.revision_state}>
							<button
								type="button"
								class="open"
								aria-label={`Open I-${i.seq} ${i.title}`}
								title={cardDetail(
									i,
									[
										status?.label,
										review && nextStep(review, i, now).says,
										asks || pr?.label,
										task?.label
									],
									c
								)}
								onclick={() => onOpen(`I-${i.seq}`)}
							></button>
							<span class="top">
								<span class="eyebrow">I-{i.seq} · {ago(i.state_since, now)}</span>
								{#if i.pr_number}
									<Badge
										label="PR #{i.pr_number}"
										text={`#${i.pr_number}`}
										href={`${REPO}/pull/${i.pr_number}`}
									/>
								{/if}
								<span class="worker">
									{#if task}
										<Badge {...task} />
									{:else if c}
										<Badge
											icon="bolt"
											text={`${workerName(c)} ${ago(c.claimed_at, now)}`}
											label="{c.agent ?? c.actor}, lease until {localTime(c.expires_at)}"
										/>
									{:else if i.delegate_to}
										<Badge
											icon="delegated"
											text={delegateName(i.delegate_to)}
											label="delegated to {delegateName(i.delegate_to)}"
										/>
									{/if}
								</span>
							</span>
							<span class="title">{i.title}</span>
							<span class="badges">
								{#if status}
									<Badge {...status} />
								{/if}
								{#if review}
									<ReviewBadge {review} card={i} {now} />
								{/if}
								{#if asks}
									<Badge
										icon="question"
										text="Decide"
										tone="bad"
										onclick={question && (() => (answering = answering === i.id ? null : i.id))}
										label="Needs a decision: {i.needs_decision}"
									/>
								{:else if pr}
									<Badge {...pr} />
								{/if}
								{#if i.waits?.length}
									<Needs waits={i.waits} label="waits for {waitText(i.waits)}" {onOpen} />
								{/if}
							</span>

							<ProgressBar class="bar" value={progress(i.progress ?? NONE)} />
						</div>
						{#if question && answering === i.id}
							{#key question.id}
								<Question intent={i.id} asked={question} {now} />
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
	.intents {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.board {
		flex: 1;
		min-height: 0;
		grid-template-columns: repeat(7, minmax(150px, 1fr));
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
	.carried-asks {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0 0.25rem 0.6rem;
		min-width: 0;
	}
	.carried-asks .link {
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: left;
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
		grid-template-columns: repeat(6, minmax(150px, 1fr)) 2.4rem;
	}
	/* The Archive follows the seven columns: a strip until opened. */
	.board:has(> .shelf) {
		grid-auto-columns: 2.4rem;
	}
	.column:is(.collapsed, .shelf) {
		padding: 0;
	}
	.strip {
		writing-mode: vertical-rl;
	}
	.card {
		position: relative;
		/* Its raised links stay below the column's sticky header. */
		isolation: isolate;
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
		margin: 0;
		white-space: nowrap;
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
	/* I-87: a thin line under the card, filled as far as gates and todos are reached. */
	.card :global(.bar) {
		margin-top: 0.35rem;
	}
	@media (max-width: 760px) {
		.board:not(:has(> .shelf)) {
			grid-auto-columns: 85vw;
		}
		.board {
			grid-template-columns: repeat(7, 85vw);
			scroll-snap-type: x mandatory;
			padding-bottom: 0.75rem;
		}
		.board:has(> .collapsed) {
			grid-template-columns: repeat(6, 85vw) 2.4rem;
		}
		/* I-293: the board clips below its padding, so the shadow must fade out inside it. */
		.column {
			scroll-snap-align: start;
			box-shadow: var(--shadow-close);
		}
	}
</style>
