<script lang="ts">
	// avenMAIA's steps as chips (I-33, I-38): the real ops a step runs, each with a short summary of
	// its input. Split out of MaiaChat.svelte (I-235, G-128).
	import { describeCall } from './maia-calls.ts';

	/** ok is undefined while the step runs. */
	type Step = { tool: string; input: string; ok?: boolean };

	let { steps }: { steps: Step[] } = $props();
</script>

<div class="steps">
	{#each steps as s, j (j)}
		{#each describeCall(s.tool, s.input) as c, k (k)}
			<span
				class="chip text-xs radius-pill"
				class:failed={s.ok === false}
				class:running={s.ok === undefined}
				title={c.detail}
			>
				{c.op}{#if s.ok === undefined && c.detail}
					<small>{c.detail}</small>
				{/if}
			</span>
		{/each}
	{/each}
</div>

<style>
	.steps {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin: -0.2rem 3rem 0.5rem 0;
	}
	.chip {
		padding: 0.1rem 0.5rem;
		background: var(--card-2);
		color: var(--muted);
		border: 0;
	}
	.chip.failed {
		color: var(--red);
	}
	.chip small {
		margin-left: 0.35rem;
		opacity: 0.8;
	}
	.chip.running {
		color: var(--navy);
		outline: 1px dashed currentColor;
	}
</style>
