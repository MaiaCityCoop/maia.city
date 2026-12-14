<script lang="ts">
	// I-478: a proposal the pending release carries has no card of its own on the board (I-291).
	// When it asks a person, its Decide stands first in the proposal column, above the release card,
	// and one tap opens the question with its answers, as on any card.
	import Badge from './Badge.svelte';
	import Question from './Question.svelte';
	import type { IntentCard } from './intents.svelte';
	import type { Question as Asked } from '../../api/shared';

	let {
		asking,
		questions,
		now,
		onOpen
	}: {
		asking: IntentCard[];
		questions: Record<string, Asked | undefined>;
		now: number;
		onOpen: (name: string) => void;
	} = $props();

	let answering = $state<string | null>(null);
</script>

{#each asking as i (i.id)}
	{@const question = questions[i.id]}
	<div class="carried-asks">
		<Badge
			icon="question"
			text="Decide"
			tone="bad"
			onclick={question && (() => (answering = answering === i.id ? null : i.id))}
			label="Needs a decision: {i.needs_decision}"
		/>
		<button type="button" class="link" onclick={() => onOpen(`I-${i.seq}`)}>
			I-{i.seq} {i.title}
		</button>
	</div>
	{#if question && answering === i.id}
		{#key question.id}
			<Question intent={i.id} asked={question} {now} />
		{/key}
	{/if}
{/each}

<style>
	.carried-asks {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0 0.25rem 0.6rem;
		min-width: 0;
	}
	.link {
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: left;
	}
</style>
