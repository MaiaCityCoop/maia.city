<script lang="ts">
	// One gate: what it demands, its source, the ratchet, its verdicts and who requires it (I-17).
	// Measured gates lead with latest, limit and baseline as large numbers over their trend (I-52).
	import { op, query } from './data.svelte';
	import { ago, short } from './format';
	import GateTrend from './GateTrend.svelte';
	import type { GateHistory } from './gate-numbers';
	import Markdown from './Markdown.svelte';
	import { REPO } from './intents.svelte';
	import AsideMeta from './shell/AsideMeta.svelte';
	import AsideSection from './shell/AsideSection.svelte';
	import { useShell } from './shell/slots.svelte';

	let {
		name,
		onClose,
		onIntent
	}: { name: string; onClose: () => void; onIntent: (name: string) => void } = $props();

	type Gate = GateHistory & {
		id: string;
		name: string;
		title: string;
		description: string;
		runner: string;
		strength: string;
		scope: string;
		state: string;
		def_hash: string | null;
		activated_by: string | null;
		activated_at: string | null;
		defs: {
			def_hash: string;
			rule: string;
			tolerance: number;
			spec: { path: string; name?: string };
			source_hash: string;
			created_at: string;
		}[];
		baselines: { value: number; commit_sha: string; at: string }[];
		required_by: { id: string; name: string; title: string; state: string }[];
	};

	const load = query(() => op<Gate>('gate.get', { id: name }), { every: 60_000 });
	const g = $derived(load.error ? null : load.value);
	/** The failed verdict whose run log is open, and that log. */
	let log = $state<{ id: string; text: string } | null>(null);

	async function openLog(id: string, hash: string) {
		if (log?.id === id) return (log = null);
		// an unreadable log is shown as such below
		const text = (await op<{ text: string }>('blob.text', { hash }).catch(() => null))?.text;
		log = { id, text: text ?? 'The log could not be read.' };
	}

	const active = $derived(g?.defs.find((d) => d.def_hash === g?.def_hash) ?? g?.defs[0]);
	const sourceHash = $derived(active?.source_hash);
	const blob = query(async () => {
		const hash = sourceHash;
		if (!hash) return null;
		const { text } = await op<{ text: string }>('blob.text', { hash });
		return { hash, text };
	});
	const source = $derived(blob.value && blob.value.hash === sourceHash ? blob.value.text : null);
	const isGuide = $derived(g?.runner === 'review' || g?.runner === 'manual');

	/** The ratchet as a step line: every baseline in order (it only moves one way). */
	const steps = $derived.by(() => {
		const b = g?.baselines.map((x) => Number(x.value)) ?? [];
		if (b.length < 2) return null;
		const min = Math.min(...b);
		const max = Math.max(...b);
		const span = max - min || 1;
		const w = 300;
		const h = 60;
		const pts = b.flatMap((v, i) => {
			const x = (i / (b.length - 1)) * w;
			const y = h - ((v - min) / span) * h;
			return i === 0 ? [`${x},${y}`] : [`${x},${h - ((b[i - 1] - min) / span) * h}`, `${x},${y}`];
		});
		return { w, h, pts: pts.join(' ') };
	});

	// I-196: the gate's name and title are the top bar; its facts, ratchet, intents and versions
	// the right aside.
	useShell(() => ({
		title: g ? `${g.name} · ${g.title}` : name,
		back: { to: 'skills', onclick: onClose },
		right: g ? details : undefined
	}));
</script>

{#if load.error}
	<p class="error" role="alert">{load.error}</p>
{/if}

{#if g}
	{#if g.description}
		<p class="desc">{g.description}</p>
	{/if}

	{#if !isGuide}
		<GateTrend {g} />
	{/if}

	<div class="main">
		<section class="card record">
			<h3 class="eyebrow">{isGuide ? 'Guideline' : 'Source'}</h3>
			{#if source == null}
				<p class="empty flush">Source not available.</p>
			{:else if isGuide}
				<Markdown text={source} />
			{:else}
				<pre class="text-compact radius-sm">{source}</pre>
			{/if}
		</section>

		{#if !isGuide}
			<section class="card record">
				<h3 class="eyebrow">Historical verdicts</h3>
				<ul class="list verdicts text-detail">
					{#each g.verdicts as v (v.id)}
						<li data-pass={v.pass}>
							<span class="dot radius-circle"></span>
							<span class="v">{v.value} <small class="text-xs">limit {v.limit_value}</small></span>
							<a
								class="text-compact"
								href={`${REPO}/commit/${v.commit_sha}`}
								target="_blank"
								rel="noopener noreferrer"
							>
								{short(v.commit_sha)}
							</a>
							<span class="where text-caption"
								>{v.pr_number ? `PR #${v.pr_number}` : v.ref.replace('refs/heads/', '')}</span
							>
							<span class="when text-caption">
								{ago(v.at)} · {v.judge}
								{#if v.log_hash}
									<button
										type="button"
										class="log radius-sm text-compact"
										onclick={() => openLog(v.id, v.log_hash!)}
									>
										{log?.id === v.id ? 'Hide log' : 'Log'}
									</button>
								{/if}
							</span>
							{#if log?.id === v.id}
								<pre class="runlog text-compact radius-sm">{log.text}</pre>
							{/if}
						</li>
					{:else}
						<li class="empty flush">No historical verdicts.</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{:else if !load.error}
	<p class="empty flush" role="status">Loading...</p>
{/if}

{#snippet details()}
	{#if g}
		<AsideMeta
			heading="Gate"
			rows={[
				{ label: 'Scope', value: g.scope },
				{ label: 'Runner', value: g.runner },
				{ label: 'Strength', value: g.strength },
				{ label: 'State', value: g.state },
				{ label: 'Rule', value: isGuide ? '' : `value ${g.rule}` },
				{
					label: 'Slack',
					value: !isGuide && active?.tolerance ? `${Number(active.tolerance) * 100}%` : ''
				},
				{ label: 'Baseline', value: isGuide ? '' : (g.baseline ?? 'none yet') },
				{ label: 'Source', value: active?.spec.path ?? '' },
				{ label: 'Version', value: g.def_hash ? `b3:${short(g.def_hash, 12)}` : '' }
			]}
		/>
		{#if !isGuide}
			<AsideSection heading="Ratchet">
				{#if steps}
					<svg
						viewBox={`-4 -4 ${steps.w + 8} ${steps.h + 8}`}
						class="ratchet"
						aria-label="Baseline history"
					>
						<polyline points={steps.pts} />
					</svg>
				{/if}
				<ul class="list baselines text-detail">
					{#each g.baselines as b (b.at)}
						<li>{b.value} <small class="text-xs">{short(b.commit_sha)} · {ago(b.at)}</small></li>
					{:else}
						<li class="empty flush">
							No baseline yet: it is set by the first passing run on main.
						</li>
					{/each}
				</ul>
			</AsideSection>
		{/if}

		<AsideSection heading="Required by">
			<ul class="list intents">
				{#each g.required_by as i (i.id)}
					<li>
						<button type="button" class="reference" onclick={() => onIntent(i.name)}>
							<span class="tag text-micro tracking-tag">{i.name}</span>{i.title}
						</button>
					</li>
				{:else}
					<li class="empty flush">
						{g.scope === 'global' ? 'Every intent (global).' : 'No intent yet.'}
					</li>
				{/each}
			</ul>
		</AsideSection>

		<AsideSection heading="Versions">
			<ul class="list defs text-compact">
				{#each g.defs as d (d.def_hash)}
					<li class:on={d.def_hash === g.def_hash}>
						b3:{short(d.def_hash, 10)} <small class="text-xs">{d.rule} · {ago(d.created_at)}</small>
					</li>
				{/each}
			</ul>
			<p class="empty flush">
				A new version takes effect when the owner signs the verification policy on Live.
			</p>
		</AsideSection>
	{/if}
{/snippet}

<style>
	.desc {
		margin: 0;
		max-width: 52rem;
		color: var(--text);
	}
	pre {
		margin: 0;
		max-height: 60vh;
		overflow: auto;
		padding: 0.8rem;
		background: var(--card-2);
	}
	.verdicts li {
		display: grid;
		grid-template-columns: 0.8rem 7rem 4.5rem 4.5rem 1fr;
		gap: 0.6rem;
		align-items: center;
		padding: 0.35rem 0;
		border-bottom: 1px solid var(--line);
	}
	.log {
		font-weight: inherit;
		margin-left: 0.4rem;
		padding: 0.05rem 0.45rem;
		border: 1px solid var(--line);
		background: none;
		color: var(--red);
		cursor: pointer;
	}
	.runlog {
		grid-column: 1 / -1;
		max-height: 20rem;
		overflow: auto;
		white-space: pre-wrap;
	}
	.verdicts li:last-child {
		border-bottom: none;
	}
	.dot {
		width: 0.65rem;
		height: 0.65rem;
		background: var(--red);
	}
	[data-pass='true'] .dot {
		background: var(--green);
	}
	.v {
		color: var(--ink);
	}
	small {
		color: var(--muted);
	}
	.where,
	.when {
		color: var(--muted);
	}
	a {
		font-family: ui-monospace, monospace;
	}
	.ratchet {
		width: 100%;
		height: 5rem;
		margin-bottom: 0.5rem;
	}
	.ratchet polyline {
		fill: none;
		stroke: var(--navy);
		stroke-width: 2;
	}
	.baselines li,
	.defs li {
		padding: 0.25rem 0;
		color: var(--ink);
	}
	.defs li {
		font-family: ui-monospace, monospace;
		color: var(--muted);
	}
	.defs li.on {
		color: var(--ink);
	}
</style>
