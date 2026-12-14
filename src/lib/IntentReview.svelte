<script lang="ts">
	// I-486: where the review of an intent stands: the round, who acts and since when, the finding
	// and the newest steps of its repair; earlier rounds folded below. Every text here is shown as
	// text: a finding is written by an agent and never becomes HTML.
	import { onMount } from 'svelte';
	import { ROUNDS } from '../../api/shared';
	import { ago, short } from './format';
	import {
		firstLine,
		isLong,
		ON_WORD,
		type Round,
		type RoundRecord,
		roundsOf
	} from './review-rounds';

	let {
		review,
		trace,
		now
	}: {
		review:
			| { says: string; on?: string; head?: string; round: number; findings: string | null }
			| null
			| undefined;
		trace: RoundRecord[];
		/** Fixed for a test; on the page the clock ticks. */
		now?: number;
	} = $props();

	let tick = $state(Date.now());
	onMount(() => {
		const t = setInterval(() => (tick = Date.now()), 15_000);
		return () => clearInterval(t);
	});
	const clock = $derived(now ?? tick);

	const rounds = $derived(roundsOf(trace));
	const current = $derived(rounds[0]);
	const earlier = $derived(rounds.slice(1));
	const verdict = $derived(current?.verdict ?? null);
	// Live's word on the current round first: it also names a red verification of the commit.
	const said = $derived(review?.findings || verdict?.text || '');
	const saidLabel = $derived(
		review?.findings || verdict?.result !== 'ready' ? 'What was found' : 'What the reviewer said'
	);
	// When the current step began: the verdict, else the READY.
	const since = $derived(verdict?.at ?? current?.ready.at);
	const head = $derived(review?.head || current?.head || '');
	const VERDICT = { ready: 'ready', findings: 'changes asked' } as const;
	const says = $derived(
		review?.says ??
			(verdict
				? `${VERDICT[verdict.result]} at ${short(head, 8)}`
				: `not reviewed at ${short(head, 8)}`)
	);
	const meta = $derived(
		[
			review?.on && `${ON_WORD[review.on] ?? review.on} acts`,
			since && `since ${ago(since, clock)}`,
			head && `commit ${short(head, 8)}`
		]
			.filter(Boolean)
			.join(' · ')
	);
	const roundLine = (r: Round) =>
		`Round ${r.n}: ${r.verdict ? VERDICT[r.verdict.result] : 'not reviewed'} at ${short(r.head, 8)}` +
		(r.verdict ? `, by ${r.verdict.by}` : '');
</script>

{#snippet text(body: string)}
	{#if isLong(body)}
		<details class="folded text-copy">
			<summary class="focus-row">{firstLine(body)}</summary>
			<p class="body">{body}</p>
		</details>
	{:else}
		<p class="body">{body}</p>
	{/if}
{/snippet}

{#if review || current}
	<section class="card record" aria-label="Review">
		<h3 class="eyebrow">Review · round {review?.round ?? current?.n} of {ROUNDS}</h3>
		<p class="says text-copy">{says}</p>
		<p class="meta text-sm">{meta}</p>
		{#if said}
			<h4 class="apart text-sm">{saidLabel}</h4>
			{@render text(said)}
		{/if}
		{#if current?.steps.length}
			<h4 class="apart text-sm">The repair so far</h4>
			<ul class="list steps text-sm">
				{#each current.steps.slice(0, 5) as s (s.id)}
					<li data-outcome={s.outcome}>
						<span class="what">{s.title}</span>
						<span class="when">{ago(s.at, clock)}</span>
					</li>
				{/each}
			</ul>
		{/if}
		{#each earlier as r (r.ready.id)}
			<details class="folded round text-sm">
				<summary class="focus-row">{roundLine(r)}</summary>
				{#if r.verdict?.text}
					<p class="body">{r.verdict.text}</p>
				{/if}
			</details>
		{/each}
	</section>
{/if}

<style>
	.says {
		margin: 0.3rem 0 0;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.meta,
	.when {
		color: var(--muted);
	}
	.meta {
		margin: 0.2rem 0 0;
	}
	.apart {
		margin: 0.7rem 0 0.2rem;
		color: var(--muted);
		font-weight: 500;
	}
	.body {
		margin: 0.2rem 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		color: var(--ink);
	}
	.steps li {
		display: flex;
		gap: 0.6rem;
		justify-content: space-between;
		padding: 0.15rem 0;
	}
	.steps .what {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.steps [data-outcome='fail'] .what {
		color: var(--red);
	}
	.when {
		flex: none;
	}
	summary {
		cursor: pointer;
		padding: 0.3rem 0;
		overflow-wrap: anywhere;
	}
	.round {
		margin-top: 0.4rem;
		border-top: 1px solid var(--line);
	}
</style>
