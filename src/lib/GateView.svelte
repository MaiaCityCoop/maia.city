<script lang="ts">
	// One gate: what it demands, its source, the ratchet, its verdicts and who requires it (I-17).
	// Measured gates lead with latest, limit and baseline as large numbers over their trend (I-52).
	import { errorText, op } from './data.svelte';
	import { ago } from './format';
	import { onMount } from 'svelte';
	import { chart, formatValue } from './gate-numbers';
	import Icon from './Icon.svelte';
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

	type Gate = {
		id: string;
		name: string;
		title: string;
		description: string;
		runner: string;
		rule: string;
		strength: string;
		scope: string;
		state: string;
		baseline: number | null;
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
		verdicts: {
			id: string;
			commit_sha: string;
			ref: string;
			pr_number: number | null;
			value: number;
			limit_value: number;
			pass: boolean;
			judge: string;
			at: string;
			/** I-75: the run log, kept only for a failing verdict. */
			log_hash: string | null;
		}[];
		required_by: { id: string; name: string; title: string; state: string }[];
	};

	let g = $state<Gate | null>(null);
	let source = $state<string | null>(null);
	/** The failed verdict whose run log is open, and that log. */
	let log = $state<{ id: string; text: string } | null>(null);

	async function openLog(id: string, hash: string) {
		if (log?.id === id) return (log = null);
		// an unreadable log is shown as such below
		const text = (await op<{ text: string }>('blob.text', { hash }).catch(() => null))?.text;
		log = { id, text: text ?? 'The log could not be read.' };
	}
	let error = $state<string | null>(null);
	const active = $derived(g?.defs.find((d) => d.def_hash === g?.def_hash) ?? g?.defs[0]);
	const isGuide = $derived(g?.runner === 'review' || g?.runner === 'manual');

	const latest = $derived(g?.verdicts[0]);
	/** Verdicts on main, oldest first: the system's own history (PR runs are listed, not plotted). */
	const onMain = $derived((g?.verdicts ?? []).filter((v) => v.pr_number == null).reverse());
	const TREND = { w: 600, h: 120 };
	/** Value and limit on one scale; the limit only where every verdict recorded one. */
	const trend = $derived.by(() => {
		const values = onMain.map((v) => Number(v.value));
		const limits = onMain.every((v) => v.limit_value != null)
			? onMain.map((v) => Number(v.limit_value))
			: [];
		const value = chart(values, TREND.w, TREND.h, limits);
		if (!value) return null;
		return { value, limit: chart(limits, TREND.w, TREND.h, values) };
	});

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

	onMount(() => load());
	// I-196: the gate's name and title are the top bar; its facts, ratchet, intents and versions
	// the right aside.
	useShell(() => ({
		title: g ? `${g.name} · ${g.title}` : name,
		back: { to: 'skills', onclick: onClose },
		right: g ? details : undefined
	}));

	async function load() {
		try {
			g = await op<Gate>('gate.get', { id: name });
			const hash =
				g.defs.find((d) => d.def_hash === g!.def_hash)?.source_hash ?? g.defs[0]?.source_hash;
			if (hash)
				source =
					// an unreadable source is shown as none
					(await op<{ text: string }>('blob.text', { hash }).catch(() => null))?.text ?? null;
		} catch (e) {
			error = errorText(e);
		}
	}
</script>

{#if error}
	<p class="error" role="alert">{error}</p>
{/if}

{#if g}
	{#if g.description}
		<p class="desc">{g.description}</p>
	{/if}

	{#if !isGuide}
		<section class="numbers" data-pass={latest?.pass ?? null}>
			<div class="figures">
				<div class="figure latest">
					<span class="label">Latest</span>
					<span class="big">{formatValue(latest?.value)}</span>
					{#if latest}
						<small>
							{latest.pr_number ? `PR #${latest.pr_number}` : 'main'} ·
							{latest.commit_sha.slice(0, 7)}
							· {ago(latest.at)}
						</small>
					{/if}
				</div>
				<div class="figure">
					<span class="label">Limit</span>
					<span class="big">{formatValue(latest?.limit_value)}</span>
					<small>rule {g.rule}</small>
				</div>
				<div class="figure">
					<span class="label">Baseline</span>
					<span class="big">{formatValue(g.baseline)}</span>
					<small>
						{g.baseline == null ? 'set by the first pass on main' : 'best value on main'}
					</small>
				</div>
			</div>
			{#if trend}
				<svg
					class="trend"
					viewBox={`-4 -4 ${TREND.w + 8} ${TREND.h + 8}`}
					preserveAspectRatio="none"
					aria-label={`Value on main over ${onMain.length} commits, with its limit`}
				>
					{#if trend.limit}
						<polyline class="limit-line" points={trend.limit.points} />
					{/if}
					<polyline class="value-line" points={trend.value.points} />
				</svg>
				<p class="legend">
					<span class="key value"></span> value <span class="key limit"></span> limit · last
					{onMain.length}
					runs on main
				</p>
			{:else}
				<p class="empty flush">The trend appears after two runs on main.</p>
			{/if}
		</section>
	{/if}

	<div class="main">
		<section class="card">
			<h3 class="eyebrow">{isGuide ? 'Guideline' : 'Source'}</h3>
			{#if source == null}
				<p class="empty flush">Source not available.</p>
			{:else if isGuide}
				<Markdown text={source} />
			{:else}
				<pre>{source}</pre>
			{/if}
		</section>

		{#if !isGuide}
			<section class="card">
				<h3 class="eyebrow">Verdicts</h3>
				<ul class="verdicts">
					{#each g.verdicts as v (v.id)}
						<li data-pass={v.pass}>
							<span class="dot"></span>
							<span class="v">{v.value} <small>limit {v.limit_value}</small></span>
							<a href={`${REPO}/commit/${v.commit_sha}`} target="_blank" rel="noopener noreferrer">
								{v.commit_sha.slice(0, 7)}
							</a>
							<span class="where">{v.pr_number ? `PR #${v.pr_number}` : 'main'}</span>
							<span class="when">
								{ago(v.at)} · {v.judge}
								{#if v.log_hash}
									<button type="button" class="log" onclick={() => openLog(v.id, v.log_hash!)}>
										{log?.id === v.id ? 'Hide log' : 'Log'}
									</button>
								{/if}
							</span>
							{#if log?.id === v.id}
								<pre class="runlog">{log.text}</pre>
							{/if}
						</li>
					{:else}
						<li class="empty flush">Not measured yet.</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{:else if !error}
	<p class="empty flush">Loading...</p>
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
				{ label: 'Version', value: g.def_hash ? `b3:${g.def_hash.slice(0, 12)}` : '' }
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
				<ul class="baselines">
					{#each g.baselines as b (b.at)}
						<li>{b.value} <small>{b.commit_sha.slice(0, 7)} · {ago(b.at)}</small></li>
					{:else}
						<li class="empty flush">
							No baseline yet: it is set by the first passing run on main.
						</li>
					{/each}
				</ul>
			</AsideSection>
		{/if}

		<AsideSection heading="Required by">
			<ul class="intents">
				{#each g.required_by as i (i.id)}
					<li>
						<button type="button" class="link" onclick={() => onIntent(i.name)}>
							<span class="tag">{i.name}</span>{i.title}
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
			<ul class="defs">
				{#each g.defs as d (d.def_hash)}
					<li class:on={d.def_hash === g.def_hash}>
						b3:{d.def_hash.slice(0, 10)} <small>{d.rule} · {ago(d.created_at)}</small>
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
	.numbers {
		padding: 1.2rem 1.6rem;
		margin-bottom: 0.8rem;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.figures {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 3rem;
		margin-bottom: 0.9rem;
	}
	.figure {
		display: grid;
		gap: 0.2rem;
	}
	.label {
		font-size: 0.62rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--muted);
	}
	.big {
		font-size: clamp(2.4rem, 5vw, 3.6rem);
		font-weight: 600;
		line-height: 1;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	[data-pass='true'] .latest .big {
		color: var(--green);
	}
	[data-pass='false'] .latest .big {
		color: var(--red);
	}
	.trend {
		width: 100%;
		height: 8rem;
	}
	.trend polyline {
		fill: none;
		vector-effect: non-scaling-stroke;
	}
	.value-line {
		stroke: var(--navy);
		stroke-width: 2.5;
	}
	.limit-line {
		stroke: var(--red);
		stroke-width: 1.5;
		stroke-dasharray: 6 4;
	}
	.legend {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin: 0.3rem 0 0;
		font-size: 0.75rem;
		color: var(--muted);
	}
	.key {
		display: inline-block;
		width: 1rem;
		border-top: 2.5px solid var(--navy);
	}
	.key.limit {
		margin-left: 0.6rem;
		border-top: 1.5px dashed var(--red);
	}
	.card {
		padding: 1rem 1.2rem;
		margin-bottom: 0.8rem;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.card h3 {
		margin: 0 0 0.6rem;
	}
	pre {
		margin: 0;
		max-height: 60vh;
		overflow: auto;
		padding: 0.8rem;
		border-radius: var(--radius-sm);
		background: var(--card-2);
		font-size: 0.78rem;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.verdicts li {
		display: grid;
		grid-template-columns: 0.8rem 7rem 4.5rem 4.5rem 1fr;
		gap: 0.6rem;
		align-items: center;
		padding: 0.35rem 0;
		font-size: 0.85rem;
		border-bottom: 1px solid var(--line);
	}
	.log {
		margin-left: 0.4rem;
		padding: 0.05rem 0.45rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: none;
		color: var(--red);
		font: inherit;
		font-size: 0.78rem;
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
		border-radius: 50%;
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
		font-size: 0.72rem;
	}
	.where,
	.when {
		font-size: 0.75rem;
		color: var(--muted);
	}
	a {
		font-family: ui-monospace, monospace;
		font-size: 0.78rem;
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
		font-size: 0.85rem;
		color: var(--ink);
	}
	.defs li {
		font-family: ui-monospace, monospace;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.defs li.on {
		color: var(--ink);
	}
	.link {
		all: unset;
		cursor: pointer;
		display: block;
		padding: 0.3rem 0;
		font-size: 0.88rem;
		color: var(--ink);
	}
	.link:hover {
		text-decoration: underline;
	}
	.tag {
		font-size: 0.62rem;
		letter-spacing: 0.12em;
		color: var(--muted);
		margin-right: 0.45rem;
	}
</style>
