<script lang="ts">
	// Read-only: everything here is written by agents through the MCP.
	import IntentNotes from './IntentNotes.svelte';
	import IntentTodos from './IntentTodos.svelte';
	import { action, op, visibleInterval } from './data.svelte';
	import { ago, short } from './format';
	import { onMount } from 'svelte';
	import Icon from './Icon.svelte';
	import { seededFetch, seedKey } from './live/seed';
	import { SCHEMA, seedStore, userKey } from './session';
	import ArtifactChip from './ArtifactChip.svelte';
	import GateRow from './GateRow.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import { countsOf, progress } from './progress';
	import { SKILLS } from '../../api/shared';
	import AsideMeta from './shell/AsideMeta.svelte';
	import AsideSection from './shell/AsideSection.svelte';
	import { useShell } from './shell/slots.svelte';
	import { followIntent, REPO, type IntentDetail } from './intents.svelte';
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
	/** I-87: gates and todos together, the same number the board card draws as a bar. */
	const counts = $derived(intent ? countsOf(intent) : { gates: 0, green: 0, todos: 0, done: 0 });
	const reached = $derived(counts.green + counts.done);
	const total = $derived(counts.gates + counts.todos);
	const column = $derived(intent && columnOf(intent, !!intent.claim));
	const stage = $derived(COLUMNS.findIndex((s) => s === column));
	const status = $derived(intent && activity(intent, !!intent.claim));

	const load = action(async () => {
		const key = seedKey(userKey(), `intent.get:${name}`, SCHEMA);
		intent = await seededFetch(
			seedStore,
			key,
			() => op<IntentDetail>('intent.get', { intent: name }),
			(stored) => {
				if (!intent) intent = stored;
			}
		);
	});
	visibleInterval(() => {
		if (!load.busy) void load.run();
	}, 30_000);
	onMount(() => {
		void load.run();
		return followIntent(name, load.run);
	});
	// I-196: the intent's name and title are the top bar; its facts, gates and artifacts the
	// right aside; its todos stand above the goal.
	useShell(() => ({
		title: intent ? `${intent.name} · ${intent.title}` : name,
		back: { to: 'intents', onclick: onClose },
		right: intent ? details : undefined
	}));
</script>

{#if load.error}
	<p class="error" role="alert">{load.error}</p>
{/if}

{#if intent}
	<section class="hero radius-card" data-state={column}>
		<div class="lead">
			{#if status}
				<p class="eyebrow">{status}</p>
			{/if}
			<ol class="stepper" aria-label="Stage">
				{#each COLUMNS as s, n (s)}
					<li
						class="radius-pill text-tiny"
						class:done={n < stage}
						class:now={n === stage}
						aria-current={n === stage ? 'step' : undefined}
						title={COLUMN_HINT[s]}
					>
						<span class="dot radius-circle"><Icon name={s} size={12} /></span>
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
			<p class="text-2xs tracking-label">
				<span class="big text-xl">{reached}/{total}</span> gates + todos
			</p>
		</div>
	</section>

	<IntentTodos todos={intent.todos} done={counts.done} />
	<IntentNotes {intent} />
{:else if !load.error}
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
			{short(intent.merge_sha)}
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
				{ label: 'Agent', value: intent.task?.says ?? '' },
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
		<AsideSection heading="Gates by Skill">
			{#each skillGroups as group (group.skill)}
				<details class="skill">
					<summary>
						<span
							class="state radius-circle"
							class:pass={group.state === 'pass'}
							class:fail={group.state === 'fail'}
						></span>
						<span class="skill-name">{group.skill}</span>
						<span class="count text-sm">{group.gates.length}</span>
						{#if group.own}
							<span class="own-count text-sm">{group.own} of this intent</span>
						{/if}
					</summary>
					<ul class="gates list text-copy">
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
			<ul class="artifacts list">
				{#each intent.artifacts as r (r.id)}
					<li>
						<ArtifactChip artifact={r} />
						{#if r.note}
							<p class="note text-aside">{r.note}</p>
						{/if}
					</li>
				{:else}
					<li class="empty flush">No artifacts yet.</li>
				{/each}
			</ul>
			<!-- I-88: the other side of a reference: intents that name this one. -->
			{#if intent.referenced_by?.length}
				<h4 class="eyebrow refby">Referenced by</h4>
				<ul class="artifacts list">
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
		border: 1px solid color-mix(in srgb, var(--bg) 18%, transparent);
		color: color-mix(in srgb, var(--bg) 55%, transparent);
	}
	.stepper .dot {
		width: 1.25rem;
		height: 1.25rem;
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
		text-transform: uppercase;
		color: color-mix(in srgb, var(--bg) 70%, transparent);
	}
	.big {
		font-family: var(--serif);
		letter-spacing: 0;
		text-transform: none;
		color: var(--navy-ink);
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
		color: var(--muted);
	}
	.refby {
		margin: 0.9rem 0 0.4rem;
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
