<script lang="ts">
	// I-462: where a finished intent stands before its submission, and the one tap that hands a
	// repair to a cloud worker once nobody works on it. Nothing is taken away before that tap.
	import Badge from './Badge.svelte';
	import { action, op } from './data.svelte';
	import {
		builderSilent,
		type ReviewFacts,
		reviewStep,
		type TaskFacts,
		taskState
	} from '../../api/shared';
	import { reviewBadge } from './card-status';
	import type { Revision } from './stages';

	let {
		review,
		revision,
		task,
		now
	}: { review: ReviewFacts; revision: Revision; task?: TaskFacts; now: number } = $props();

	const badge = $derived(reviewBadge(review, revision, now));
	/** Nobody repairs it: nobody has it, its session went quiet, or the worker stopped or never started. */
	const alone = $derived(
		reviewStep(review, revision) === 'changes' &&
			!review.question &&
			(!review.back ||
				builderSilent(review, now) ||
				(review.back.how === 'start' && !!task && taskState(task, now) === 'failed'))
	);
	const relieve = action(() =>
		op('intent.delegate', { intent: review.intent_id, to: 'cloud-worker' })
	);
</script>

{#if badge}
	<Badge {...badge} />
{/if}
{#if alone}
	<span role="status" aria-busy={relieve.busy}>
		<Badge
			icon="delegated"
			text="To a cloud worker"
			tone="busy"
			label={`Hand the repair of ${review.intent} to a cloud worker`}
			onclick={() => void relieve.run()}
		/>
	</span>
{/if}
{#if relieve.error}
	<span class="error text-2xs" role="alert">{relieve.error}</span>
{/if}
