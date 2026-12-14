<script lang="ts">
	// I-462: what happens next with a finished intent (nextStep in api/shared/review.ts), and the one
	// tap a person has where nobody is on it any more. Nothing is taken away before that tap.
	import Badge from './Badge.svelte';
	import { action, op } from './data.svelte';
	import { type Beside, nextStep, type ReviewFacts } from '../../api/shared';
	import { reviewBadge } from './card-status';

	let { review, card, now }: { review: ReviewFacts; card: Beside; now: number } = $props();

	const badge = $derived(reviewBadge(review, card, now));
	const alone = $derived(nextStep(review, card, now).tap);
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
			label={`Give ${review.intent} to a cloud worker to go on`}
			onclick={() => void relieve.run()}
		/>
	</span>
{/if}
{#if relieve.error}
	<span class="error text-2xs" role="alert">{relieve.error}</span>
{/if}
