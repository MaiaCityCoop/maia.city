<script lang="ts">
	// I-459: stopped cloud worker starts. I-478: the board says nothing about starts while they are
	// allowed; they are stopped by telling a session (agent.brake on) or by live itself. Only stopped
	// starts stand above the columns, in red, because only a person may start them again.
	import { action, op } from './data.svelte';
	import { ago } from './format';
	import type { Brake } from '../../api/shared';

	let { brake, waiting, now }: { brake: Brake | undefined; waiting: number; now: number } =
		$props();

	const turn = action((on: boolean) => op('agent.brake', { on }));
</script>

{#if brake?.on}
	<section class="brake text-compact" aria-label="Cloud worker starts" aria-busy={turn.busy}>
		<p class="stopped">
			{brake.title} ({brake.agent ?? brake.actor}, {ago(brake.at, now)} ago){waiting
				? `. ${waiting} waiting`
				: ''}
		</p>
		<button type="button" disabled={turn.busy} onclick={() => turn.run(false)}>Start again</button>
		{#if turn.error}
			<p class="error" role="alert">{turn.error}</p>
		{/if}
	</section>
{/if}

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
