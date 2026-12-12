<script lang="ts">
	// Read-only: everything here is written by agents through the MCP.
	import { errorText, op } from './data.svelte';
	import { ago, short } from './format';
	import { onMount } from 'svelte';
	import Icon from './Icon.svelte';
	import Markdown from './Markdown.svelte';
	import { seededFetch, seedKey } from './live/seed';
	import { SCHEMA, seedStore, userKey } from './session';
	import ArtifactChip from './ArtifactChip.svelte';
	import GateRow from './GateRow.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import { countsOf, progress } from './progress';
	import { SKILLS } from '../../api/shared';
	import TraceItem from './TraceItem.svelte';
	import AsideMeta from './shell/AsideMeta.svelte';
	import AsideSection from './shell/AsideSection.svelte';
	import { useShell } from './shell/slots.svelte';
	import { REPO, type IntentDetail } from './intents.svelte';
	import { activity, COLUMN_HINT, COLUMN_LABEL, COLUMNS, columnOf, STATE_LABEL } from './stages';

	let {
		name,
		onClose,
		onGate = () => {},
		onIntent = () => {}
	}: {
		name: string;
		onClose: () => void;
		onGate?: (name: string) => void;
		onIntent?: (name: string) => void;
	} = $props();

	let intent = $state<IntentDetail | null>(null);
	let error = $state<string | null>(null);
	let researchOpen = $state(false);
	let traceFilter = $state<string>('all');

	const KINDS = [
		'decided',
		'tried',
		'rejected',
		'tested',
		'learned',
		'blocked',
		'measured',
		'state',
		'note'
	];
	const kindsPresent = $derived(KINDS.filter((k) => intent?.trace.some((t) => t.kind === k)));
	const trace = $derived(
		intent?.trace.filter((t) => traceFilter === 'all' || t.kind === traceFilter) ?? []
	);
	/**
	 * I-69: the intent's gates and the global guidelines by Skill, as collapsible items with a count
	 * and a pass state. I-87: every Skill starts collapsed.
	 */
	const skillGroups = $derived(
		[...SKILLS, null].flatMap((skill) => {
			const gates = (intent?.gates ?? []).filter((g) => (g.skill ?? null) === skill);
			if (!gates.length) return [];
			const own = gates.filter((g) => g.required).length;
			const state = gates.some((g) => g.pass === false)
				? 'fail'
				: gates.every((g) => g.pass)
					? 'pass'
					: 'open';
			return [{ skill: skill ?? 'No skill yet', gates, own, state }];
		})
	);
	const todosDone = $derived(intent?.todos.filter((t) => t.done).length ?? 0);
	/** I-87: gates and todos together, the same number the board card draws as a bar. */
	const counts = $derived(intent ? countsOf(intent) : { gates: 0, green: 0, todos: 0, done: 0 });
	const reached = $derived(counts.green + counts.done);
	const total = $derived(counts.gates + counts.todos);
	const column = $derived(intent && columnOf(intent, !!intent.claim));
	const stage = $derived(COLUMNS.findIndex((s) => s === column));
	const status = $derived(intent && activity(intent, !!intent.claim));

	onMount(async () => {
		// Paint the last version of this intent while the fresh one loads (I-18), and never wait on
		// the browser's cache before asking the API: a stalled IndexedDB hung this page (I-234).
		const key = seedKey(userKey(), `intent.get:${name}`, SCHEMA);
		try {
			intent = await seededFetch(
				seedStore,
				key,
				() => op<IntentDetail>('intent.get', { intent: name }),
				(stored) => {
					if (!intent) intent = stored;
				}
			);
		} catch (e) {
			error = errorText(e);
		}
	});

	// I-196: the intent's name and title are the top bar; its facts, todos, gates and artifacts the
	// right aside.
	useShell(() => ({
		title: intent ? `${intent.name} · ${intent.title}` : name,
		back: { to: 'intents', onclick: onClose },
		right: intent ? details : undefined
	}));
</script>

{#if error}
	<p class="error" role="alert">{error}</p>
{/if}

{#if intent}
	<section class="hero" data-state={column}>
		<div class="lead">
			{#if status}
				<p class="eyebrow">{status}</p>
			{/if}
			<ol class="stepper" aria-label="Stage">
				{#each COLUMNS as s, n (s)}
					<li
						class:done={n < stage}
						class:now={n === stage}
						aria-current={n === stage ? 'step' : undefined}
						title={COLUMN_HINT[s]}
					>
						<span class="dot"><Icon name={s} size={12} /></span>
						<span class="lbl">{COLUMN_LABEL[s]}</span>
					</li>
				{/each}
			</ol>
		</div>
		<!-- I-104: progress as a line, drawn by the same component as the board cards. -->
		<div class="progress-line">
			<ProgressBar
				value={progress(countsOf(intent))}
				label={`${reached} of ${total} gates and todos reached`}
			/>
			<p><span class="big">{reached}/{total}</span> gates + todos</p>
		</div>
	</section>

	<div class="main">
		<section class="card">
			<h3 class="eyebrow">Goal</h3>
			{#if intent.goal}
				<Markdown text={intent.goal} />
			{:else}
				<p class="empty flush">No goal written yet.</p>
			{/if}
		</section>

		<section class="card">
			<div class="head">
				<h3 class="eyebrow">Research</h3>
				{#if intent.research}
					<button type="button" class="chip" onclick={() => (researchOpen = !researchOpen)}>
						{researchOpen ? 'Collapse' : 'Read all'}
					</button>
				{/if}
			</div>
			{#if intent.research}
				<div class:clamp={!researchOpen}><Markdown text={intent.research} /></div>
			{:else}
				<p class="empty flush">No research yet.</p>
			{/if}
		</section>

		<section class="card">
			<div class="head">
				<h3 class="eyebrow">Trace</h3>
				<span class="count">{intent.trace.length} records</span>
			</div>
			{#if kindsPresent.length > 1}
				<div class="filters" role="group" aria-label="Trace filter">
					{#each ['all', ...kindsPresent] as k (k)}
						<button
							type="button"
							class="chip"
							class:on={traceFilter === k}
							onclick={() => (traceFilter = k)}
						>
							{k}
						</button>
					{/each}
				</div>
			{/if}
			<ol class="trace">
				{#each trace as t (t.id)}
					<TraceItem item={t} />
				{:else}
					<li class="empty flush">Nothing recorded yet.</li>
				{/each}
			</ol>
		</section>
	</div>
{:else if !error}
	<p class="empty flush" role="status">Loading...</p>
{/if}

{#snippet prLink()}
	{#if intent?.pr_number}
		<a href={`${REPO}/pull/${intent.pr_number}`} target="_blank" rel="noopener noreferrer">
			PR #{intent.pr_number}
		</a>
	{/if}
{/snippet}

{#snippet mergeLink()}
	{#if intent?.merge_sha}
		<a href={`${REPO}/commit/${intent.merge_sha}`} target="_blank" rel="noopener noreferrer">
			{intent.merge_sha.slice(0, 7)}
		</a>
	{/if}
{/snippet}

{#snippet details()}
	{#if intent}
		<AsideMeta
			heading="Intent"
			rows={[
				{
					label: 'State',
					value: status ?? `${STATE_LABEL[intent.state]} for ${ago(intent.state_since)}`
				},
				{ label: 'Revision', value: intent.revision_head ? short(intent.revision_head) : '' },
				{
					label: 'Snapshot',
					value: intent.verified_snapshot ? `S-${intent.verified_snapshot}` : ''
				},
				{ label: 'About', value: intent.description ?? '' },
				{ label: 'PR', value: intent.pr_number ? prLink : '' },
				{ label: 'Branch', value: intent.branch ?? '' },
				{ label: 'Merged', value: !intent.phase && intent.merge_sha ? mergeLink : '' }
			]}
		/>
		<AsideSection heading="Todos">
			<div class="head">
				<span class="numeral">{todosDone}<small>/{intent.todos.length}</small></span>
			</div>
			<ul class="todos">
				{#each intent.todos as t (t.id)}
					<li class:done={t.done}>
						<span class="box">
							{#if t.done}
								<Icon name="check" size={13} />
							{/if}
						</span>
						<span>
							{t.title}
							{#if t.dropped}
								<span class="dropped">Dropped: {t.dropped}</span>
							{/if}
						</span>
					</li>
				{:else}
					<li class="empty flush">No todos yet.</li>
				{/each}
			</ul>
		</AsideSection>

		<AsideSection heading="Gates by Skill">
			{#each skillGroups as group (group.skill)}
				<details class="skill">
					<summary>
						<span
							class="state"
							class:pass={group.state === 'pass'}
							class:fail={group.state === 'fail'}
						></span>
						<span class="skill-name">{group.skill}</span>
						<span class="count">{group.gates.length}</span>
						{#if group.own}
							<span class="own-count">{group.own} of this intent</span>
						{/if}
					</summary>
					<ul class="gates">
						{#each group.gates as g (g.id)}
							<li class:own={g.required}>
								<GateRow
									name={g.name}
									title={g.title}
									description={g.description}
									status={g.pass === true
										? 'pass'
										: g.pass === false
											? 'fail'
											: g.runner === 'review' || g.runner === 'manual'
												? 'guideline'
												: 'not measured'}
									meta={[
										g.runner,
										g.strength,
										g.required ? 'this intent' : g.scope === 'global' ? 'global' : ''
									]
										.filter(Boolean)
										.join(' · ')}
									onOpen={onGate}
								/>
							</li>
						{:else}
							<p class="empty flush">No gates referenced yet.</p>
						{/each}
					</ul>
				</details>
			{/each}
		</AsideSection>

		<AsideSection heading="Artifacts">
			<ul class="artifacts">
				{#each intent.artifacts as r (r.id)}
					<li>
						<ArtifactChip artifact={r} />
						{#if r.note}
							<p class="note">{r.note}</p>
						{/if}
					</li>
				{:else}
					<li class="empty flush">No artifacts yet.</li>
				{/each}
			</ul>
			<!-- I-88: the other side of a reference: intents that name this one. -->
			{#if intent.referenced_by?.length}
				<h4 class="eyebrow refby">Referenced by</h4>
				<ul class="artifacts">
					{#each intent.referenced_by as other (other.id)}
						<li>
							<button type="button" class="gate" onclick={() => onIntent(other.name)}>
								{other.name}
								{other.title}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</AsideSection>
	{/if}
{/snippet}

<style>
	.hero {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 2rem;
		background: var(--navy);
		color: var(--navy-ink);
		border-radius: var(--radius);
		padding: 1.3rem 1.6rem;
		margin-bottom: 0.8rem;
		box-shadow: var(--shadow);
	}
	.hero .lead {
		flex: 1 1 20rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.hero .eyebrow {
		color: color-mix(in srgb, var(--bg) 70%, transparent);
		margin: 0;
	}
	.stepper {
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0.9rem 0 0;
		padding: 0;
	}
	.stepper li {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.15rem 0.55rem 0.15rem 0.15rem;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--bg) 18%, transparent);
		color: color-mix(in srgb, var(--bg) 55%, transparent);
		font-size: 0.7rem;
	}
	.stepper .dot {
		width: 1.25rem;
		height: 1.25rem;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in srgb, var(--bg) 10%, transparent);
	}
	.stepper li.done {
		color: color-mix(in srgb, var(--bg) 85%, transparent);
	}
	.stepper li.now {
		background: var(--amber);
		border-color: var(--amber);
		color: var(--amber-ink);
		font-weight: 600;
	}
	.stepper li.now .dot {
		background: color-mix(in srgb, var(--ink) 12%, transparent);
	}
	.progress-line {
		flex: 1 1 100%;
		min-width: 0;
		--progress-height: 6px;
		--progress-track: color-mix(in srgb, var(--bg) 14%, transparent);
		--progress-fill: var(--amber);
	}
	.progress-line p {
		margin: 0.4rem 0 0;
		font-size: 0.6rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: color-mix(in srgb, var(--bg) 70%, transparent);
	}
	.big {
		font-family: var(--serif);
		font-size: 1.5rem;
		letter-spacing: 0;
		text-transform: none;
		color: var(--navy-ink);
	}

	.card {
		background: var(--card);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		padding: 1rem 1.2rem;
		margin-bottom: 0.8rem;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.6rem;
	}
	.card h3 {
		margin: 0 0 0.6rem;
	}
	.head h3 {
		margin: 0;
	}
	.count {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.numeral {
		font-family: var(--serif);
		font-size: 1.6rem;
		line-height: 1;
		color: var(--green);
	}
	.numeral small {
		font-size: 0.9rem;
		color: var(--muted);
	}
	.chip {
		font-size: 0.75rem;
		padding: 0.25rem 0.75rem;
	}
	.chip.on {
		background: var(--navy);
		border-color: var(--navy);
		color: var(--navy-ink);
	}
	.clamp {
		max-height: 9rem;
		overflow: hidden;
		mask-image: linear-gradient(to bottom, black 60%, transparent);
	}

	ul,
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin: 1rem 0 0.4rem;
	}
	.trace li {
		display: grid;
		grid-template-columns: 1.2rem 1fr;
		gap: 0.5rem;
		padding: 0.45rem 0;
		font-size: 0.9rem;
		border-bottom: 1px solid var(--line);
	}
	.trace li:last-child {
		border-bottom: none;
	}

	.todos li {
		display: flex;
		gap: 0.6rem;
		align-items: flex-start;
		padding: 0.25rem 0;
		font-size: 0.88rem;
		color: var(--ink);
	}
	.box {
		flex: none;
		width: 1.1rem;
		height: 1.1rem;
		margin-top: 0.1rem;
		border-radius: 50%;
		border: 1.5px solid var(--line);
		display: grid;
		place-items: center;
	}
	.todos li.done {
		color: var(--muted);
		text-decoration: line-through;
	}
	/* inline-block: the done line-through does not cross the reason. */
	.todos .dropped {
		display: inline-block;
		font-size: 0.8rem;
	}
	.todos li.done .box {
		background: var(--green);
		border-color: var(--green);
		color: var(--white);
	}
	.skill summary {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		cursor: pointer;
		padding: 0.35rem 0;
	}
	.skill-name {
		font-weight: 600;
	}
	.skill .count {
		color: var(--muted);
	}
	.own-count {
		margin-left: auto;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.refby {
		margin: 0.9rem 0 0.4rem;
	}
	.gates li {
		font-size: 0.88rem;
	}
	.gates li + li {
		border-top: 1px solid var(--line);
	}
	.gates p,
	.artifacts p {
		margin: 0;
	}
	.state {
		flex: none;
		width: 0.8rem;
		height: 0.8rem;
		margin-top: 0.35rem;
		border-radius: 50%;
		border: 2px solid var(--muted);
		box-sizing: border-box;
	}
	.state.pass {
		background: var(--green);
		border-color: var(--green);
	}
	.state.fail {
		background: var(--red);
		border-color: var(--red);
	}
	.gate {
		all: unset;
		cursor: pointer;
		color: var(--ink);
	}
	.gate:hover {
		text-decoration: underline;
	}
	.artifacts li {
		display: grid;
		gap: 0.2rem;
		padding: 0.3rem 0;
	}
	.artifacts li:last-child {
		border-bottom: none;
	}
	.artifacts .note {
		font-size: 0.82rem;
		color: var(--muted);
		margin-top: 0.2rem;
	}

	@media (max-width: 900px) {
		/* stacked, the stepper and the progress line each take the card's width, not a basis */
		.hero {
			flex-direction: column;
			align-items: stretch;
			gap: 1.2rem;
			padding: 1.8rem;
		}
		.hero .lead,
		.progress-line {
			flex: none;
		}
	}
</style>
