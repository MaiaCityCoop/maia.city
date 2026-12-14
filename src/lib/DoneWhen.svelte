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
	const running = $derived(intent.revision_state === 'checking');
</script>

{#snippet why(r: CheckResult)}
	<p>{reasonOf(r)}</p>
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

{#snippet proof(g: Proof)}
	{@const state = stateOf(g, checks)}
	{@const result = resultOf(g, checks)}
	<details class="proof" data-state={state}>
		<summary class="focus-row">
			<span class="mark radius-circle"></span>
			<span class="what">{g.title}</span>
			<span class="state text-sm">
				{STATE_WORD[state]}{#if state !== 'open' && checks?.at}
					<span class="at">, {stamp(checks.at)} UTC</span>
				{/if}
			</span>
		</summary>
		<div class="more text-sm">
			{#if state === 'failed' && result}
				{@render why(result)}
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
		<li class="todo" class:done={todo.done}>
			<span class="box radius-circle">
				{#if todo.done}
					<Icon name="check" size={13} />
				{/if}
			</span>
			<span>
				<span class="what">{todo.title}</span>
				<span class="sr">{todo.done ? '(done)' : '(open)'}</span>
				{#if todo.dropped}
					<span class="dropped text-sm">Dropped: {todo.dropped}</span>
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
		{#each list.proofs as g (g.id)}
			<li>{@render proof(g)}</li>
		{/each}
		{#if !list.proofs.length && !intent.gates.some((g) => g.required)}
			<li class="empty flush">No proof of its own yet.</li>
		{/if}
	</ul>
	{#if list.done.length}
		<details class="folded text-copy">
			<summary class="focus-row">{plural(list.done.length, 'finished todo')}</summary>
			<ul class="list">
				{@render steps(list.done)}
			</ul>
		</details>
	{/if}
	{#if checks?.failed.length}
		<details class="general failed text-sm">
			<summary class="focus-row">{generalLine(checks)}</summary>
			<ul class="list">
				{#each checks.failed as r, n (n)}
					<li>
						<p class="what">{r.title}</p>
						<div class="more">{@render why(r)}</div>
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
	}
	.box {
		display: grid;
		place-items: center;
	}
	.done .what {
		color: var(--muted);
		text-decoration: line-through;
	}
	.done .box {
		background: var(--green);
		border-color: var(--green);
		color: var(--white);
	}
	.dropped {
		display: block;
		color: var(--muted);
	}
	.under {
		padding-left: 1.7rem;
	}
	summary {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.1rem 0.6rem;
		padding: 0.35rem 0;
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	/* The title takes the line; the state moves below it when both do not fit. */
	.proof .what {
		flex: 1 1 12rem;
		min-width: 0;
	}
	.mark {
		width: 0.7rem;
		height: 0.7rem;
		margin: 0 0.2rem;
		border: 2px solid var(--muted);
		align-self: center;
	}
	.state {
		color: var(--muted);
	}
	[data-state='passed'] {
		--is: var(--green);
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
	[data-state='outdated'] .mark {
		border-color: var(--green);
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
