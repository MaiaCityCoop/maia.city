<script lang="ts">
	// I-463: what still has to happen, and what proves that it did, in one list: each proof below
	// the todo it proves, then one quiet line for the general checks that opens only the failed.
	import {
		doneWhen,
		generalLine,
		type Proof,
		reasonOf,
		resultOf,
		STATE_WORD,
		stateOf
	} from './done-when';
	import type { CheckResult } from '../../api/shared';
	import { plural, stamp } from './format';
	import Icon from './Icon.svelte';
	import { type IntentDetail, REPO } from './intents.svelte';

	let { intent, onGate }: { intent: IntentDetail; onGate: (name: string) => void } = $props();

	const checks = $derived(intent.checks);
	const list = $derived(doneWhen(intent.todos, intent.gates));
	const proved = $derived([...list.open, ...list.done].some((s) => s.proofs.length));
	const running = $derived(intent.revision_state === 'checking');
</script>

{#snippet links(r: CheckResult)}
	{#if checks?.run}
		<a href={`${REPO}/actions/runs/${checks.run}`} target="_blank" rel="noopener noreferrer"
			>See the run</a
		>
	{/if}
	{#if r.name}
		<button type="button" class="reference" onclick={() => onGate(r.name ?? '')}>
			Open {r.name}
		</button>
	{/if}
{/snippet}

{#snippet opens()}
	<span class="opens"><Icon name="chevron" size={13} /></span>
{/snippet}

{#snippet proof(g: Proof, also = false)}
	{@const state = stateOf(g, checks)}
	{@const result = resultOf(g, checks)}
	<!-- I-487: a proof's mark is a todo's box: a check when passed, an x when failed, else empty (CSS). -->
	<details class={also ? 'proof also' : 'proof'} data-state={state}>
		<summary class="focus-row">
			<span class="mark radius-circle">
				<Icon name={state === 'passed' ? 'check' : 'x'} size={13} />
			</span>
			<span class="line">
				<span class="what">{g.title}</span>
				<span class="state text-sm">
					{STATE_WORD[state]}{#if (state === 'passed' || result) && checks?.at}
						<span class="at">, {stamp(checks.at)} UTC</span>
					{/if}
				</span>
			</span>
			{@render opens()}
			{#if state === 'failed' && result}
				<span class="reason text-sm">{reasonOf(result)}</span>
			{/if}
		</summary>
		<div class="more text-sm">
			{#if state === 'failed' && result}
				{@render links(result)}
			{:else}
				<p>{g.description || 'No description.'}</p>
				<button type="button" class="reference" onclick={() => onGate(g.name)}>
					Open {g.name}
				</button>
			{/if}
		</div>
	</details>
{/snippet}

{#snippet steps(rows: typeof list.open)}
	{#each rows as { todo, proofs } (todo.id)}
		{@const word = todo.dropped ? 'dropped' : todo.done ? 'done' : 'open'}
		<li class={`todo ${word}`}>
			<span class="box radius-circle">
				{#if word !== 'open'}
					<Icon name={word === 'done' ? 'check' : 'x'} size={13} />
				{/if}
			</span>
			<span>
				<span class="what">{todo.title}</span>
				<span class="sr">({word})</span>
				{#if todo.dropped}
					<span class="because text-sm">Dropped: {todo.dropped}</span>
				{/if}
			</span>
		</li>
		{#each proofs as g (g.id)}
			<li class="under">{@render proof(g)}</li>
		{/each}
	{/each}
{/snippet}

<section class="card record" aria-label="Done when">
	<h3 class="eyebrow">Done when</h3>
	<ul class="list text-copy">
		{@render steps(list.open)}
		{#if !intent.todos.length}
			<li class="empty flush">No todos yet.</li>
		{/if}
		{#if intent.todos.length && !proved}
			<li class="empty flush">No step has a proof yet.</li>
		{/if}
	</ul>
	{#if list.done.length}
		<details class="folded text-copy">
			<summary class="focus-row">
				{plural(list.done.length, 'finished todo')}
				{@render opens()}
			</summary>
			<ul class="list">
				{@render steps(list.done)}
			</ul>
		</details>
	{/if}
	{#if list.unlinked.length}
		<h4 class="apart text-sm">Also required, proves no step</h4>
		<ul class="list text-copy">
			{#each list.unlinked as g (g.id)}
				<li>{@render proof(g, true)}</li>
			{/each}
		</ul>
	{/if}
	{#if checks?.failed.length}
		<details class="general failed text-sm">
			<summary class="focus-row">
				{generalLine(checks)}
				{@render opens()}
			</summary>
			<ul class="list">
				{#each checks.failed as r, n (n)}
					<li>
						<p class="what">{r.title}</p>
						<div class="more">
							<p>{reasonOf(r)}</p>
							{@render links(r)}
						</div>
					</li>
				{/each}
				{#if checks.failures > checks.failed.length}
					<li>And {checks.failures - checks.failed.length} more, in the run.</li>
				{/if}
			</ul>
		</details>
	{:else}
		<p class="general text-sm">{generalLine(checks, running)}</p>
	{/if}
</section>

<style>
	.todo {
		display: flex;
		gap: 0.6rem;
		align-items: flex-start;
		padding: 0.25rem 0;
		color: var(--ink);
	}
	.what {
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.box,
	.mark {
		flex: none;
		width: 1.1rem;
		height: 1.1rem;
		box-sizing: border-box;
		margin-top: 0.1rem;
		border: 1.5px solid var(--line);
		display: grid;
		place-items: center;
		color: var(--white);
	}
	.done .what {
		color: var(--muted);
		text-decoration: line-through;
	}
	/* Only a pass or a failure has a sign in its circle. */
	[data-state]:not([data-state='passed'], [data-state='failed']) > summary > .mark > :global(*) {
		display: none;
	}
	.done .box {
		background: var(--green);
		border-color: var(--green);
	}
	.dropped .what,
	.because {
		color: var(--muted);
	}
	.because {
		display: block;
	}
	.opens {
		display: grid;
		align-self: center;
		color: var(--muted);
		transition: transform 0.15s ease;
	}
	details[open] > summary > .opens {
		transform: rotate(90deg);
	}
	.reason {
		grid-column: 2 / -1;
		color: var(--red);
		overflow-wrap: anywhere;
	}
	.apart {
		margin: 0.7rem 0 0;
		color: var(--muted);
		font-weight: 500;
	}
	.under {
		padding-left: 1.7rem;
	}
	/* The text takes what is left and wraps within it; the arrow keeps its own column. */
	summary {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 0.1rem 0.6rem;
		padding: 0.35rem 0;
		cursor: pointer;
		list-style: none;
	}
	.proof > summary {
		grid-template-columns: auto minmax(0, 1fr) auto;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.1rem 0.6rem;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	/* The title takes the line; the state moves below it when both do not fit. */
	.proof .what {
		flex: 1 1 12rem;
		min-width: 0;
	}
	.state {
		color: var(--muted);
	}
	[data-state='passed'] {
		--is: var(--green);
	}
	/* A required gate that proves no step passes quietly: green is for proofs. */
	.also[data-state='passed'] {
		--is: var(--muted);
	}
	[data-state='failed'] {
		--is: var(--red);
	}
	:is([data-state='passed'], [data-state='failed']) .mark {
		background: var(--is);
		border-color: var(--is);
	}
	:is([data-state='passed'], [data-state='failed']) .state {
		color: var(--is);
	}
	/* The time a check passed is quiet; the word carries the state. */
	.at {
		color: var(--muted);
	}
	.more {
		display: grid;
		gap: 0.3rem;
		justify-items: start;
		padding: 0 0 0.5rem 1.7rem;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.more p,
	.general p {
		margin: 0;
	}
	.folded > summary,
	.general {
		color: var(--muted);
	}
	.general {
		margin: 0.6rem 0 0;
		padding-top: 0.5rem;
		border-top: 1px solid var(--line);
	}
	.general.failed > summary {
		color: var(--red);
		font-weight: 600;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
