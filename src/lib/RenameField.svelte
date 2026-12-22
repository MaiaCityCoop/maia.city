<script lang="ts">
	import Button from './brand/Button.svelte';
	import { action } from './data.svelte';
	// The one place on the profile page where a person types: a name, for themselves or for
	// one of their passkeys. the no-inputs rule names this file (Samuel, 2026-12-09: rename on the profile page).

	let {
		id,
		label,
		value,
		max = 40,
		onSave,
		onCancel
	}: {
		id: string;
		label: string;
		value: string;
		max?: number;
		onSave: (name: string) => Promise<void>;
		onCancel: () => void;
	} = $props();

	// The field starts from the current name and is the person's from then on.
	let name = $state((() => value)());
	const save = action(() => onSave(name.trim()));
</script>

<form
	class="rename"
	onsubmit={(e) => {
		e.preventDefault();
		save.run();
	}}
>
	<label class="label" for={id}>{label}</label>
	<input {id} bind:value={name} required maxlength={max} autocomplete="off" />
	<span class="actions">
		<Button small type="submit" disabled={save.busy || !name.trim() || name.trim() === value}>
			Save
		</Button>
		<Button small onclick={onCancel} disabled={save.busy}>Cancel</Button>
	</span>
	{#if save.error}
		<p class="error" role="alert">{save.error}</p>
	{/if}
</form>

<style>
	.rename {
		display: grid;
		gap: 0.5rem;
		margin: 0.4rem 0;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
	}
	.rename > p {
		margin: 0;
	}
</style>
