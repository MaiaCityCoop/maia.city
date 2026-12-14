<script lang="ts">
	// I-263, I-317, I-369: every flow, for admins, drawn from what runs. By default a flow is its
	// story: who acts in lanes, the steps in time order, what starts each, the loops back, and the
	// plumbing as a note on its step (src/lib/flow/story.ts); its summary sits on top. States zooms
	// in on the actors' machines: triggers, the actor framed with its states, its operation, the
	// outbox and the adapters (src/lib/flow/graph.ts). Both come from the declarations and the one
	// trace (actor.flows). The left aside chooses one flow or all and a subject, named, whose route
	// lights up (actor.route); a tap on a node opens it in the right aside, the drawer on a phone.
	// Read-only: flows change in code.
	import { op, query } from './data.svelte';
	import Icon from './Icon.svelte';
	import Canvas from './flow/Canvas.svelte';
	import { TYPES } from './flow/FlowNode.svelte';
	import { graphOf, type FlowNode, type Lane, type Outbox } from './flow/graph';
	import { litOf, type Route } from './flow/route';
	import { READABLE, storyGraph } from './flow/story';
	import Inspector, { type MailFlow } from './flow/Inspector.svelte';
	import PipelinePanel from './PipelinePanel.svelte';
	import AsideNav from './shell/AsideNav.svelte';
	import AsideSection from './shell/AsideSection.svelte';
	import { reveal, useShell } from './shell/slots.svelte';

	const flows = query(() =>
		Promise.all([
			op<{ flows: Lane[]; outbox: Outbox }>('actor.flows', { limit: 100 }),
			op<{ flows: MailFlow[] }>('mail.flows')
		])
	);
	const lanes = $derived(flows.value?.[0].flows ?? null);
	const outbox = $derived(flows.value?.[0].outbox ?? { waiting: 0, adapters: [] });
	const mail = $derived(flows.value?.[1].flows ?? []);
	/** The flow chosen in the aside; until then the intent flow, or the first. */
	let chosen = $state<string | null>(null);
	const flow = $derived(
		chosen ?? (lanes?.some((l) => l.kind === 'intent') ? 'intent' : (lanes?.[0]?.kind ?? 'all'))
	);
	let picked = $state<string | null>(null);
	const routed = query(() =>
		picked ? op<Route>('actor.route', { subject: picked }) : Promise.resolve(null)
	);
	/** The picked subject's route, once it is the one read. */
	const route = $derived(routed.value?.subject === picked ? (routed.value ?? null) : null);
	let selected = $state<string | null>(null);

	const drawn = $derived((lanes ?? []).filter((l) => flow === 'all' || l.kind === flow));
	/** Story (the round trip) or states (the actors' machines); a flow with no story has states only. */
	let zoom = $state<'story' | 'states'>('story');
	const told = $derived(drawn.some((l) => l.story));
	const view = $derived(told ? zoom : 'states');
	const graph = $derived(view === 'story' ? storyGraph(drawn, outbox) : graphOf(drawn, outbox));
	const summary = $derived(flow === 'all' ? null : (drawn[0]?.story?.summary ?? null));
	const LEGEND = {
		story: [
			['lane', 'Who acts: one band per party'],
			['step', 'A step: who does what'],
			['start', 'Where the flow starts, and on what'],
			['end', 'Where it ends'],
			['person', 'Arrow: a person acts'],
			['event', 'Arrow: an event'],
			['schedule', 'Arrow: the schedule'],
			['loop', 'Dashed: a loop back'],
			['note', 'via …: the outbox and adapter, with its budget'],
			['traced', 'Dashed box: read from the trace']
		],
		states: Object.entries(TYPES)
			.filter(([t]) => t !== 'lane' && t !== 'step')
			.map(([t, v]) => [t, v.label])
	} as const;
	const lit = $derived(litOf(graph, route));
	const node = $derived(graph.nodes.find((n) => n.id === selected) ?? null);
	const laneOf = (kind: string | null) => (lanes ?? []).find((l) => l.kind === kind) ?? null;
	const mailOf = (n: FlowNode) =>
		n.type === 'actor' && n.kind?.startsWith('mail.')
			? (mail.find((m) => `mail.${m.name}` === n.kind) ?? null)
			: null;

	function choose(kind: string) {
		chosen = kind;
		selected = null;
	}
	function select(n: FlowNode) {
		selected = n.id;
		reveal('right');
	}
	const pick = (subject: string) => (picked = picked === subject ? null : subject);
	const subjectName = (subject: string) =>
		(lanes ?? []).flatMap((l) => l.subjects).find((s) => s.subject === subject)?.label ?? subject;

	useShell(() => ({ left: aside, right: node ? inspector : undefined }));
</script>

<section class="flows" aria-label="Flows" aria-busy={flows.loading}>
	{#if flows.error}
		<p class="error" role="alert">{flows.error}</p>
	{/if}
	{#if lanes === null && !flows.error}
		<p role="status">Loading…</p>
	{/if}
	{#if lanes && !lanes.length}
		<p class="meta text-sm">No actor flow is declared yet.</p>
	{/if}
	{#if lanes?.length}
		<header class="top">
			{#if summary}
				<p class="summary text-sm">{summary}</p>
			{/if}
			{#if told}
				<div class="zoom" role="group" aria-label="View">
					<button
						class="text-sm"
						type="button"
						aria-pressed={view === 'story'}
						onclick={() => (zoom = 'story')}
					>
						Story
					</button>
					<button
						class="text-sm"
						type="button"
						aria-pressed={view === 'states'}
						onclick={() => (zoom = 'states')}
					>
						States
					</button>
				</div>
			{/if}
		</header>
		{#key view}
			<Canvas
				{graph}
				{lit}
				{selected}
				onSelect={select}
				readable={view === 'story' ? READABLE : 0}
			/>
		{/key}
	{/if}
</section>
<PipelinePanel />

{#snippet aside()}
	<AsideNav
		heading="Flows"
		items={[
			{
				key: 'all',
				label: 'All flows',
				count: lanes?.length,
				on: flow === 'all',
				pick: () => choose('all')
			},
			...(lanes ?? []).map((l) => ({
				key: l.kind,
				label: l.kind,
				count: l.states.length,
				on: flow === l.kind,
				pick: () => choose(l.kind)
			}))
		]}
	/>
	<AsideSection heading="Pick a subject to light its route">
		{#if routed.error}
			<p class="error" role="alert">{routed.error}</p>
		{/if}
		{#if picked && !route && !routed.error}
			<p class="meta text-sm" role="status">Reading {picked}…</p>
		{/if}
		{#if route}
			<p class="meta text-sm">
				{subjectName(route.subject)} is in <strong>{route.state}</strong>; {route.steps.length}
				steps, {route.waiting.length} waiting.
			</p>
		{/if}
		<div class="picks">
			{#each drawn as l (l.kind)}
				{#each l.subjects as s (s.subject)}
					<button
						class="radius-sm text-xs"
						type="button"
						aria-pressed={picked === s.subject}
						onclick={() => pick(s.subject)}
					>
						{flow === 'all' ? `${l.kind} · ` : ''}{s.label ?? s.key} · {s.state}
					</button>
				{/each}
			{:else}
				<p class="meta text-sm">No subject yet.</p>
			{/each}
		</div>
	</AsideSection>
	<AsideSection heading="Legend">
		<ul class="legend text-sm">
			{#each LEGEND[view] as [type, label] (type)}
				<li data-type={type}>
					<span
						class="key"
						class:radius-pill={type === 'start' || type === 'end'}
						class:radius-sm={type === 'traced'}
						class:text-xs={type === 'note'}
						aria-hidden="true"
					>
						{#if type in TYPES}
							<Icon name={TYPES[type as keyof typeof TYPES].icon} size={15} />
						{/if}
					</span>
					<span>{label}</span>
				</li>
			{/each}
		</ul>
		{#if view === 'states'}
			<p class="meta text-sm">
				Edges: messages in, transitions taken, effects waiting; dotted, an answer back.
			</p>
		{/if}
	</AsideSection>
{/snippet}

{#snippet inspector()}
	{#if node}
		<Inspector {node} lane={laneOf(node.kind)} {outbox} {route} {lit} mail={mailOf(node)} />
	{/if}
{/snippet}

<style>
	.flows {
		display: flex;
		flex-direction: column;
		height: calc(100dvh - 6.5rem - var(--bar-room));
		min-height: 24rem;
	}
	.meta {
		color: var(--muted);
	}
	.picks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}
	.picks button {
		font-weight: inherit;
		padding: 0.2rem 0.55rem;
		border: 1px solid var(--line);
		background: none;
		color: var(--text);
		font-family: var(--mono);
		overflow-wrap: anywhere;
	}
	.picks button[aria-pressed='true'] {
		border-color: var(--amber);
		background: color-mix(in srgb, var(--amber) 14%, transparent);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
		padding: 0 0 0.6rem;
	}
	.summary {
		flex: 1 1 20rem;
		margin: 0;
		color: var(--ink);
	}
	.zoom {
		display: flex;
		gap: 0.3rem;
	}
	.zoom button {
		padding: 0.2rem 0.7rem;
	}
	.zoom button[aria-pressed='true'] {
		border-color: var(--navy);
		background: color-mix(in srgb, var(--navy) 12%, transparent);
	}
	.legend {
		display: grid;
		grid-template-columns: 1fr;
		gap: 0.3rem 0.6rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.legend li {
		display: grid;
		grid-template-columns: 1.6rem 1fr;
		align-items: center;
		gap: 0.45rem;
	}
	.legend .key {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 1.6rem;
		height: 1rem;
		color: var(--navy);
	}
	.legend [data-type='trigger'] .key,
	.legend [data-type='loop'] .key {
		color: var(--coral);
	}
	.legend [data-type='operation'] .key,
	.legend [data-type='schedule'] .key {
		color: var(--ember);
	}
	.legend [data-type='outbox'] .key,
	.legend [data-type='note'] .key {
		color: var(--muted);
	}
	.legend [data-type='adapter'] .key {
		color: var(--green);
	}
	/* The story's marks drawn as they look on the canvas. */
	.legend [data-type='start'] .key {
		background: var(--coral);
	}
	.legend [data-type='end'] .key {
		background: var(--navy);
	}
	.legend [data-type='person'] .key,
	.legend [data-type='event'] .key,
	.legend [data-type='schedule'] .key,
	.legend [data-type='loop'] .key {
		height: 0;
		border-top: 2px solid;
	}
	.legend [data-type='event'] .key {
		color: var(--muted);
	}
	.legend [data-type='loop'] .key {
		border-top-style: dashed;
	}
	.legend [data-type='traced'] .key {
		border: 1.5px dashed var(--navy);
	}
	.legend [data-type='note'] .key::before {
		content: 'via';
		font-family: var(--mono);
	}
</style>
