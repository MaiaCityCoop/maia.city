<script lang="ts">
	// avenMAIA's way to her answer, step by step in plain words. While she works it stands open with
	// what happens now and the seconds since the question; afterwards it folds into one line.
	// no error state: it fetches nothing; a call that failed is one of its lines.
	import Icon from './Icon.svelte';
	import Logo from './Logo.svelte';
	import { type Coming, type Did, journey, nowDoing } from './maia-journey';
	import { stopwatch } from './stopwatch.svelte';

	let {
		steps,
		live = false,
		coming = null
	}: { steps: Did[]; live?: boolean; coming?: Coming | null } = $props();

	const lines = $derived(journey(steps));
	const running = $derived(lines.some((l) => l.state === 'now'));
	const clock = stopwatch();
	$effect(() => {
		if (!live) return;
		clock.start();
		return clock.stop;
	});
</script>

{#snippet way()}
	<ol>
		{#each lines as l, n (n)}
			<li class={l.state} title={l.op}>
				<span class="mark">
					{#if l.state === 'now'}
						<Logo size={16} class="spark" />
					{:else}
						<Icon
							name={l.state === 'done' ? 'check' : l.state === 'failed' ? 'x' : 'up'}
							size={14}
						/>
					{/if}
				</span>
				{l.text}
			</li>
		{/each}
		{#if live && !running}
			<li class="now">
				<span class="mark"><Logo size={16} class="spark" /></span>
				{nowDoing(steps, coming)}
			</li>
		{/if}
	</ol>
{/snippet}

{#if live}
	<div class="journey" role="status">
		{@render way()}
		<small class="text-xs">{clock.seconds} s</small>
	</div>
{:else}
	<details class="text-xs">
		<summary>How she got there: {lines.length} {lines.length > 1 ? 'steps' : 'step'}</summary>
		{@render way()}
	</details>
{/if}

<style>
	.journey {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-3);
	}
	small,
	details,
	li {
		color: var(--ink-2);
	}
	small {
		font-variant-numeric: tabular-nums;
	}
	details {
		margin: 0 3rem var(--space-2) 0;
	}
	summary {
		cursor: pointer;
	}
	ol {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	details ol {
		padding-top: var(--space-2);
	}
	li {
		display: flex;
		gap: var(--space-2);
	}
	.now {
		color: var(--ink);
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 1rem;
		height: 1lh;
		color: var(--leaf);
	}
	.failed .mark {
		color: var(--serious);
	}
	.again .mark {
		color: var(--ink-2);
	}
	.mark :global(.spark) {
		animation: spark 1.6s ease-in-out infinite;
	}
	@keyframes spark {
		50% {
			transform: scale(1.15) rotate(45deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.mark :global(.spark) {
			animation: none;
		}
	}
</style>
