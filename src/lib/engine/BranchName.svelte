<script lang="ts">
	// Names a new branch that starts at the version in view. The no-inputs rule names this file
	// (Samuel, 2026-12-28: branches and versions are explicitly wanted).
	import Button from '../brand/Button.svelte';
	import { action } from '../data.svelte';

	let { onSave }: { onSave: (name: string) => Promise<void> } = $props();
	let open = $state(false);
	let name = $state('');
	const save = action(async () => {
		await onSave(name);
		open = false;
		name = '';
	});
	/** What a branch may be called, out of whatever was typed. */
	const plain = (text: string) =>
		text
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-/, '')
			.slice(0, 63);
</script>

{#if open}
	<form
		onsubmit={(e) => {
			e.preventDefault();
			void save.run(); // its failure is shown as its error
		}}
	>
		<label class="label" for="branch-name">Name of the new branch</label>
		<input
			id="branch-name"
			value={name}
			oninput={(e) => (name = e.currentTarget.value = plain(e.currentTarget.value))}
			required
			autocomplete="off"
		/>
		<span>
			<Button small type="submit" disabled={save.busy || !name}>Create</Button>
			<Button small onclick={() => (open = false)}>Cancel</Button>
		</span>
		{#if save.error}
			<p class="error text-sm" role="alert">{save.error}</p>
		{/if}
	</form>
{:else}
	<div><Button small onclick={() => (open = true)}>New branch from here</Button></div>
{/if}

<style>
	form,
	div {
		margin: var(--space-2) 0 var(--space-4);
	}
	form {
		display: grid;
		gap: var(--space-2);
	}
	input {
		width: 100%;
	}
	p {
		margin: 0;
	}
</style>
