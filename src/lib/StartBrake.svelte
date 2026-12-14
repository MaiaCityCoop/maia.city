<script lang="ts">
	// I-459: the one switch that stops every further start of a cloud worker. I-478: while starts are
	// allowed it is one small named icon button in the Building column's header (`switch`); stopped
	// starts are the one line above the columns (`stopped`), in red, and one tap starts them again.
	import { action, op } from './data.svelte';
	import { ago } from './format';
	import Icon from './Icon.svelte';
	import type { Brake } from '../../api/shared';

	let {
		brake,
		waiting,
		now,
		switch: inHeader = false,
		stopped: line = false
	}: {
		brake: Brake | undefined;
		waiting: number;
		now: number;
		switch?: boolean;
		stopped?: boolean;
	} = $props();

	const turn = action((on: boolean) => op('agent.brake', { on }));
</script>

{#if line && brake?.on}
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
{:else if inHeader && !brake?.on}
	<button
		type="button"
		class="switch"
		aria-label={`Stop cloud worker starts${waiting ? `, ${waiting} waiting for room` : ''}`}
		title={`Cloud workers start${waiting ? `, ${waiting} waiting for room` : ''}. Stop starts.`}
		aria-busy={turn.busy}
		disabled={turn.busy}
		onclick={() => turn.run(true)}
	>
		<Icon name="stop" size={13} />
		{#if waiting}
			<span class="waiting" aria-hidden="true">{waiting}</span>
		{/if}
	</button>
	{#if turn.error}
		<p class="error" role="alert">{turn.error}</p>
	{/if}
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
	.brake button {
		min-height: 2rem;
	}
	/* A tap of 32px, quiet until hovered or focused. */
	.switch {
		all: unset;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.2rem;
		min-width: 2rem;
		min-height: 2rem;
		border-radius: var(--radius-sm);
		color: var(--muted);
	}
	.waiting {
		font-size: var(--text-2xs);
	}
	.switch:hover {
		color: var(--red);
	}
	.switch:focus-visible {
		outline: 2px solid var(--amber);
		outline-offset: -2px;
	}
	.switch:disabled {
		cursor: default;
		opacity: 0.6;
	}
	.error {
		flex-basis: 100%;
	}
</style>
