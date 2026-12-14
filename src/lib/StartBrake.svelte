<script lang="ts">
	// I-459: the one switch that stops every further start of a cloud worker. When live stopped them
	// itself the line asks whether to go on, and one tap answers.
	import { action, op } from './data.svelte';
	import { ago } from './format';
	import type { Brake } from '../../api/shared';

	let { brake, waiting, now }: { brake: Brake | undefined; waiting: number; now: number } =
		$props();

	const turn = action((on: boolean) => op('agent.brake', { on }));
</script>

<section class="brake text-compact" aria-label="Cloud worker starts" aria-busy={turn.busy}>
	{#if brake?.on}
		<p class="stopped">
			{brake.title} ({brake.agent ?? brake.actor}, {ago(brake.at, now)} ago){waiting
				? `. ${waiting} waiting`
				: ''}
		</p>
		<button type="button" disabled={turn.busy} onclick={() => turn.run(false)}>Start again</button>
	{:else}
		<p>Cloud workers start{waiting ? `, ${waiting} waiting for room` : ''}</p>
		<button type="button" disabled={turn.busy} onclick={() => turn.run(true)}>Stop starts</button>
	{/if}
	{#if turn.error}
		<p class="error" role="alert">{turn.error}</p>
	{/if}
</section>

<style>
	.brake {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem 0.7rem;
		margin-bottom: 0.6rem;
		color: var(--muted);
	}
	p {
		margin: 0;
	}
	.stopped {
		color: var(--red);
	}
	button {
		min-height: 2rem;
	}
</style>
