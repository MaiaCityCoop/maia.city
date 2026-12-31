<script lang="ts">
	// A calm page between two pictures, in one of the brand's colours: its running head under a line
	// of light, as a magazine prints it, and what it says.
	import type { Snippet } from 'svelte';
	import { MONTH } from './league';

	let { tone, topic, children }: { tone: 'light' | 'dark'; topic: string; children: Snippet } =
		$props();
</script>

<section class:dark={tone === 'dark'}>
	<div class="spread">
		<p class="head beam text-sm">
			<strong>{topic}</strong><span>Solarpunk League</span><span>{MONTH}</span>
		</p>
		{@render children()}
	</div>
</section>

<style>
	section {
		padding: clamp(4rem, 9vw, 8rem) max(var(--space-4), 5vw);
		background: var(--ground);
		overflow: clip;
	}
	.dark {
		background: var(--ink);
		color: var(--paper);
		--ink-2: var(--pale);
	}
	.spread {
		max-width: 76rem;
		margin: 0 auto;
	}
	.head {
		display: flex;
		justify-content: space-between;
		gap: var(--space-4);
		margin: 0 0 clamp(2.5rem, 6vw, 5rem);
		padding-top: var(--space-3);
		color: var(--ink-2);
	}
	strong {
		color: var(--light-ink);
	}
	.dark strong {
		color: var(--light);
	}
	@media (max-width: 600px) {
		.head span:first-of-type {
			display: none;
		}
	}
</style>
