<script lang="ts">
	// Every gate, grouped by its Skill (I-69): the law of the system, read-only (I-17). Measured
	// gates lead with their numbers: the latest value large beside its limit, and its trend on
	// main (I-52).
	import { allPages, errorText } from './data.svelte';
	import { ago } from './format';
	import { onMount } from 'svelte';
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
		latest: {
			pass: boolean;
			value: number;
			limit: number;
			commit_sha: string;
			pr_number: number | null;
			at: string;
		} | null;
		/** Values of the last 20 verdicts on main, oldest first. */
		trend: number[];
		required_by: number;
		skill: string | null;
		/** I-103: what the Skill is about, from the skill table. */
		skill_line: string | null;
	};

	let all = $state<LibraryGate[]>([]);
	let loaded = $state(false);
	let error = $state<string | null>(null);
	let filter = $state('all');
	const FILTERS = ['all', 'global', 'test', 'metric', 'review', 'proof', 'manual'];
	const matches = (g: LibraryGate, f: string) =>
		f === 'all' || (f === 'global' ? g.scope === 'global' : g.runner === f);
	/** Every gate by Skill, in the Skills' order; gates without one come last. */
	const groups = $derived(
		[
			...SKILLS.map((name) => {
				const gates = all.filter((g) => g.skill === name);
				return { skill: name as string, line: gates[0]?.skill_line ?? '', gates };
			}),
			{
				skill: 'No skill yet',
				line: 'Gates nobody has put in a Skill.',
				gates: all.filter((g) => !g.skill)
			}
		].filter((s) => s.gates.length)
	);
	const current = $derived(groups.find((s) => s.skill === skill) ?? null);
	const count = (f: string) => (current?.gates ?? []).filter((g) => matches(g, f)).length;
	const shown = $derived((current?.gates ?? []).filter((g) => matches(g, filter)));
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
				? `${g.rule}${g.latest ? ` · ${g.latest.pr_number ? `PR #${g.latest.pr_number}` : 'main'} ${g.latest.commit_sha.slice(0, 7)} · ${ago(g.latest.at)}` : ''}`
				: g.strength,
			g.required_by ? `${g.required_by} ${g.required_by === 1 ? 'intent' : 'intents'}` : ''
		]
			.filter(Boolean)
			.join(' · ');
	const measured = (g: LibraryGate) => g.runner === 'test' || g.runner === 'metric';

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

	onMount(async () => {
		try {
			all = await allPages<LibraryGate>('gate.library');
		} catch (e) {
			error = errorText(e);
		} finally {
			loaded = true;
		}
	});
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
				class="tile"
				data-state={stateOf(group.gates)}
				aria-label={`Open ${group.skill}`}
				onclick={() => onSkill(group.skill)}
			>
				<span class="dot"></span>
				<span class="tile-name">{group.skill}</span>
				<span class="tile-line">{group.line}</span>
				<span class="tile-count">
					{group.gates.length - guidelines}
					{group.gates.length - guidelines === 1 ? 'gate' : 'gates'} · {guidelines}
					{guidelines === 1 ? 'guideline' : 'guidelines'}
				</span>
			</button>
		{:else}
			{#if loaded}
				<p class="empty">No gates yet.</p>
			{/if}
		{/each}
	</div>
{:else}
	<ul class="list">
		{#each shown as g (g.id)}
			<li>
				<GateRow
					name={g.name}
					title={g.title}
					description={g.description}
					status={status(g)}
					value={measured(g) && g.latest ? Number(g.latest.value) : null}
					limit={measured(g) && g.latest ? Number(g.latest.limit) : null}
					trend={measured(g) ? g.trend : []}
					meta={meta(g)}
					{onOpen}
				/>
			</li>
		{:else}
			{#if loaded}
				<li class="empty">No gates in {skill}.</li>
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
			count: count(f),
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
		border-radius: var(--radius, 14px);
		border: 1px solid var(--line);
		background: var(--card);
		box-shadow: var(--shadow);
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
		border-radius: 50%;
		background: var(--muted);
	}
	.tile[data-state='pass'] .dot {
		background: var(--green, #2e8b57);
	}
	.tile[data-state='fail'] .dot {
		background: var(--red, #c0392b);
	}
	.tile-name {
		font-weight: 700;
		font-size: 1.1rem;
	}
	.tile-line {
		color: var(--muted);
		font-size: 0.88rem;
	}
	.tile-count {
		margin-top: 0.3rem;
		font-size: 0.82rem;
		color: var(--muted);
	}
	.error {
		color: var(--red);
	}
	.empty {
		color: var(--muted);
		padding: 1rem;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0.4rem 1rem;
		background: var(--card);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
	}
	.list li + li {
		border-top: 1px solid var(--line);
	}
</style>
