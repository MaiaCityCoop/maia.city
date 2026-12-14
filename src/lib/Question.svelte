<script lang="ts">
	// I-459: a question an agent put to a person. One tap answers it, on a phone too.
	import AnswerField from './AnswerField.svelte';
	import { action, op } from './data.svelte';
	import { ago, short } from './format';
	import type { Question } from '../../api/shared';

	let {
		intent,
		asked,
		now,
		onAnswered
	}: {
		intent: string;
		/**
		 * The one record the text, the answers and the id come from. Show it under {#key asked.id}:
		 * words typed for one question never answer the next.
		 */
		asked: Question;
		now: number;
		onAnswered?: () => void;
	} = $props();

	const answers = $derived(
		(asked.answers ?? []).toSorted(
			(a, b) => Number(b === asked.recommended) - Number(a === asked.recommended)
		)
	);
	const answer = action(async (decision: string) => {
		await op('intent.decide', { intent, decision, question: asked.id });
		onAnswered?.();
	});
</script>

<section class="question" aria-busy={answer.busy} aria-label={`Question: ${asked.question}`}>
	<p class="text-copy">{asked.question}</p>
	<p class="who text-2xs">
		{asked.agent ?? asked.actor}{asked.session ? ` ${short(asked.session, 8)}` : ''} asked
		{ago(asked.at, now)} ago
	</p>
	{#if answers.length}
		<div class="answers">
			{#each answers as a (a)}
				<button
					type="button"
					class:recommended={a === asked.recommended}
					disabled={answer.busy}
					onclick={() => answer.run(a)}
				>
					{a}{a === asked.recommended ? ' (recommended)' : ''}
				</button>
			{/each}
		</div>
	{/if}
	<AnswerField busy={answer.busy} onAnswer={answer.run} />
	{#if answer.error}
		<p class="error" role="alert">{answer.error}</p>
	{/if}
</section>

<style>
	.question {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.5rem;
		border: 1px solid var(--red);
		border-radius: var(--radius-notice);
		padding: 0.6rem;
		margin-bottom: 0.6rem;
		overflow-wrap: anywhere;
	}
	p {
		margin: 0;
	}
	.who {
		color: var(--muted);
	}
	.answers {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	/* A finger's width, also in a narrow column. */
	.answers button {
		flex: 1 1 auto;
		min-height: 2.75rem;
		max-width: 100%;
		white-space: normal;
	}
	.recommended {
		font-weight: 600;
	}
</style>
