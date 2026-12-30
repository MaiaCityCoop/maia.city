<script lang="ts">
	// Nominate a startup. A first look at the form: it sends nothing and keeps nothing.
	import Button from '../brand/Button.svelte';
	import { CATEGORIES, type Category, MOST, picked } from './league';

	const FIELDS = [
		{ name: 'startup', label: 'Startup or project' },
		{ name: 'founders', label: 'Who builds it' },
		{ name: 'country', label: 'Country' },
		{ name: 'site', label: 'Website' }
	];
	const all = Object.entries(CATEGORIES) as [Category, string][];
	let chosen = $state<Category[]>([]);
	let seen = $state(false);
</script>

<form
	class="glass"
	onsubmit={(e) => {
		e.preventDefault();
		seen = true;
	}}
>
	<h2 class="text-2xl">Nominate a startup</h2>
	<p class="text-md">Yours, or one you love. Each month Maia turns nominees into a short film.</p>
	<div class="fields">
		{#each FIELDS as { name, label } (name)}
			<label class="label">{label}<input {name} required autocomplete="off" /></label>
		{/each}
	</div>
	<label class="label"
		>What does it make better, in one sentence?<textarea
			name="line"
			rows="2"
			required
		></textarea></label
	>
	<fieldset>
		<legend class="label">What it is good for, up to {MOST}</legend>
		{#each all as [id, name] (id)}
			{@const on = chosen.includes(id)}
			<button
				type="button"
				class="pick edged text-sm"
				aria-pressed={on}
				disabled={!on && chosen.length === MOST}
				onclick={() => (chosen = picked(chosen, id))}
			>
				{name}
			</button>
		{/each}
	</fieldset>
	<div class="send">
		<Button type="submit" disabled={!chosen.length}>Submit now</Button>
		<p class="text-sm" role="status">
			{seen
				? 'That is how it will feel. Nothing was sent: this is a preview.'
				: 'A preview: nothing is sent or stored yet.'}
		</p>
	</div>
</form>

<style>
	form {
		width: min(38rem, 100%);
		box-sizing: border-box;
		display: grid;
		gap: var(--space-4);
		padding: var(--space-6) clamp(var(--space-4), 4vw, var(--space-6));
	}
	h2,
	p {
		margin: 0;
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
		gap: var(--space-3) var(--space-4);
	}
	.label {
		display: grid;
		gap: var(--space-1);
		color: var(--ink);
	}
	:is(input, textarea) {
		width: 100%;
		background: color-mix(in srgb, var(--paper) 70%, transparent);
	}
	textarea {
		resize: vertical;
	}
	fieldset {
		border: 0;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-3);
	}
	legend {
		padding: 0 0 var(--space-2);
	}
	.pick {
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--paper) 55%, transparent);
		font-weight: 600;
		--edge: var(--paper);
	}
	.pick[aria-pressed='true'] {
		background: var(--ink);
		color: var(--paper);
		--edge: var(--light);
	}
	.send {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
</style>
