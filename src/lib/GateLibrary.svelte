<script lang="ts">
	// Every gate, grouped by its Skill (I-69): the law of the system, read-only (I-17). Measured
	// gates lead with their numbers: the latest value large beside its limit, and its trend on
	// main (I-52).
	import { allPages, query } from './data.svelte';
	import { ago, plural, short } from './format';
	import { readingSource, type GateReading } from './gate-numbers';
	import type { Gate } from './intents.svelte';
	import GateRow from './GateRow.svelte';
	import { SKILLS } from '../../api/shared';
	import AsideMeta from './shell/AsideMeta.svelte';
	import AsideNav from './shell/AsideNav.svelte';
	import { useShell } from './shell/slots.svelte';

	// I-84: a grid of Skills first; opening one lists its gates and guidelines.
	let {
		onOpen,
		skill = null,
		onSkill = () => {}
	}: {
		onOpen: (name: string) => void;
		skill?: string | null;
		onSkill?: (skill: string | null) => void;
	} = $props();

	type LibraryGate = Omit<Gate, 'required' | 'pass' | 'skill'> & {
		state: 'draft' | 'active' | 'retired';
		def_hash: string | null;
		latest: GateReading | null;
		/** Values of the last 20 verdicts on main, oldest first. */
		trend: number[];
		required_by: number;
		skill: string | null;
		/** I-103: what the Skill is about, from the skill table. */
		skill_line: string | null;
	};

	const library = query(() => allPages<LibraryGate>('gate.library'), { every: 60_000 });
	const all = $derived(library.error ? [] : (library.value ?? []));
	const error = $derived(library.error);
	let filter = $state('all');
	const FILTERS = ['all', 'global', 'test', 'metric', 'review', 'proof', 'manual', 'retired'];
	const matches = (g: LibraryGate, f: string) =>
		f === 'all' || (f === 'global' ? g.scope === 'global' : g.runner === f);
	/** A Skill's gates are the ones that hold now; its retired ones stand apart, for the history. */
	const split = (gates: LibraryGate[]) => ({
		gates: gates.filter((g) => g.state !== 'retired'),
		retired: gates.filter((g) => g.state === 'retired')
	});
	/** Every gate by Skill, in the Skills' order; gates without one come last. */
	const groups = $derived(
		[
			...SKILLS.map((name) => {
				const gates = all.filter((g) => g.skill === name);
				return { skill: name as string, line: gates[0]?.skill_line ?? '', ...split(gates) };
			}),
			{
				skill: 'No skill yet',
				line: 'Gates nobody has put in a Skill.',
				...split(all.filter((g) => !g.skill))
			}
		].filter((s) => s.gates.length || s.retired.length)
	);
	const current = $derived(groups.find((s) => s.skill === skill) ?? null);
	const under = (f: string) =>
		f === 'retired'
			? (current?.retired ?? [])
			: (current?.gates ?? []).filter((g) => matches(g, f));
	const shown = $derived(under(filter));
	const isGuideline = (g: LibraryGate) => g.runner === 'review' || g.runner === 'manual';
	/** A Skill's state: fail if any of its gates fails, open if one is not measured yet, else pass. */
	const stateOf = (gates: LibraryGate[]) => {
		const states = gates.filter((g) => g.state === 'active').map(status);
		if (states.includes('fail')) return 'fail';
		return states.includes('not measured') ? 'open' : 'pass';
	};
	const status = (g: LibraryGate) =>
		g.state !== 'active'
			? g.state
			: g.runner === 'review' || g.runner === 'manual'
				? 'guideline'
				: !g.latest
					? 'not measured'
					: g.latest.pass
						? 'pass'
						: 'fail';

	/** I-117: what a row says under its title once opened. */
	const meta = (g: LibraryGate) =>
		[
			g.runner,
			g.scope === 'global' ? 'global' : '',
			measured(g)
				? `${g.rule}${g.latest ? ` · ${readingSource(g.latest)} ${short(g.latest.commit_sha)} · ${ago(g.latest.at)}` : ''}`
				: g.strength,
			g.required_by ? plural(g.required_by, 'intent') : ''
		]
			.filter(Boolean)
			.join(' · ');
	const measured = (g: LibraryGate) =>
		g.runner === 'test' || g.runner === 'metric' || g.runner === 'proof';

	// I-196: an open Skill names the top bar, its filters are the left aside, its facts the right.
	useShell(() =>
		skill
			? {
					title: skill,
					back: { to: 'skills', onclick: () => onSkill(null) },
					left: filters,
					right: facts
				}
			: {}
	);
</script>

{#if error}
	<p class="error" role="alert">{error}</p>
{/if}

{#if !skill}
	<div class="grid">
		{#each groups as group (group.skill)}
			{@const guidelines = group.gates.filter(isGuideline).length}
			<button
				type="button"
				class="tile panel"
				data-state={stateOf(group.gates)}
				aria-label={`Open ${group.skill}`}
				onclick={() => onSkill(group.skill)}
			>
				<span class="dot radius-circle"></span>
				<span class="tile-name text-lg">{group.skill}</span>
				<span class="tile-line text-copy">{group.line}</span>
				<span class="tile-count text-aside">
					{plural(group.gates.length - guidelines, 'gate')} · {plural(guidelines, 'guideline')}
				</span>
			</button>
		{:else}
			{#if !library.loading}
				<p class="empty padded">No gates yet.</p>
			{/if}
		{/each}
	</div>
{:else}
	<ul class="list panel">
		{#each shown as g (g.id)}
			<li>
				<GateRow
					name={g.name}
					title={g.title}
					description={g.description}
					status={status(g)}
					value={measured(g) && g.latest ? Number(g.latest.value) : null}
					limit={measured(g) && g.latest?.limit != null ? Number(g.latest.limit) : null}
					trend={measured(g) && !g.latest?.snapshot ? g.trend : []}
					meta={meta(g)}
					{onOpen}
				/>
			</li>
		{:else}
			{#if !library.loading}
				<li class="empty padded">No gates in {skill}.</li>
			{/if}
		{/each}
	</ul>
{/if}

{#snippet filters()}
	<AsideNav
		heading="Filter gates"
		items={FILTERS.map((f) => ({
			key: f,
			label: f,
			count: under(f).length,
			on: filter === f,
			pick: () => (filter = f)
		}))}
	/>
{/snippet}

{#snippet facts()}
	{@const guides = (current?.gates ?? []).filter(isGuideline).length}
	<AsideMeta
		heading="Skill"
		rows={[
			{ label: 'About', value: current?.line ?? '' },
			{ label: 'Gates', value: (current?.gates.length ?? 0) - guides },
			{ label: 'Guidelines', value: guides },
			{ label: 'State', value: current ? stateOf(current.gates) : '' }
		]}
	/>
{/snippet}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
		gap: 0.8rem;
		margin-top: 0.8rem;
	}
	.tile {
		position: relative;
		display: grid;
		gap: 0.3rem;
		text-align: left;
		padding: 1rem 1.1rem 0.9rem;
		border: 1px solid var(--line);
		cursor: pointer;
		font: inherit;
		color: var(--ink);
	}
	.tile:hover {
		border-color: var(--amber);
	}
	.tile .dot {
		position: absolute;
		top: 1rem;
		right: 1rem;
		width: 0.6rem;
		height: 0.6rem;
		background: var(--muted);
	}
	.tile[data-state='pass'] .dot {
		background: var(--green);
	}
	.tile[data-state='fail'] .dot {
		background: var(--red);
	}
	.tile-name {
		font-weight: 700;
	}
	.tile-line {
		color: var(--muted);
	}
	.tile-count {
		margin-top: 0.3rem;
		color: var(--muted);
	}
	.list {
		padding: 0.4rem 1rem;
	}
	.list li + li {
		border-top: 1px solid var(--line);
	}
</style>
