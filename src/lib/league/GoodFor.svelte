<script lang="ts">
	// The last question: what a startup is good for. Taps only.
	import Button from '../brand/Button.svelte';
	import { CATEGORIES, type Category, MOST, picked } from './league';

	let {
		chosen = $bindable(),
		busy,
		error,
		onsubmit,
		onback
	}: {
		chosen: Category[];
		busy: boolean;
		error: string | null;
		onsubmit: () => void;
		onback: () => void;
	} = $props();
	const all = Object.entries(CATEGORIES) as [Category, string][];
</script>

<h1 class="text-2xl">What is it good for? Up to {MOST}.</h1>
<div class="picks">
	{#each all as [id, name] (id)}
		{@const on = chosen.includes(id)}
		<button
			type="button"
			class="pick edged text-md"
			aria-pressed={on}
			disabled={!on && chosen.length === MOST}
			onclick={() => (chosen = picked(chosen, id))}
		>
			{name}
		</button>
	{/each}
</div>
{#if error}
	<p class="error" role="alert">{error}</p>
{/if}
<div class="picks">
	<Button variant="primary" disabled={busy || !chosen.length} onclick={onsubmit}>Submit now</Button>
	<Button onclick={onback} disabled={busy}>Back</Button>
</div>

<style>
	h1,
	p {
		margin: 0;
	}
	.picks {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2) var(--space-3);
	}
	.pick {
		padding: var(--space-2) var(--space-4);
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--paper) 55%, transparent);
		font-weight: 600;
		--edge: var(--paper);
	}
	@media (max-width: 600px) {
		.picks {
			column-gap: var(--space-2);
		}
		.pick {
			padding: var(--space-1) var(--space-3);
		}
	}
	.pick[aria-pressed='true'] {
		background: var(--ink);
		color: var(--paper);
		--edge: var(--light);
	}
</style>
