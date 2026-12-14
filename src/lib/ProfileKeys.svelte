<script lang="ts">
	// I-451: the Passkeys rows of the profile page. Profile.svelte owns the calls and the rows' look.
	import { day } from './format';
	import { iso, type Key, type Part } from './profile-load';
	import RenameField from './RenameField.svelte';

	let {
		keys,
		busy,
		onRename,
		onAdd,
		onRemove
	}: {
		keys: Part<Key[]>;
		busy: boolean;
		onRename: (id: string, name: string) => Promise<void>;
		onAdd: () => void;
		onRemove: (id: string) => void;
	} = $props();

	let editing = $state<string | null>(null);
	const list = $derived(keys.ok ? keys.data : []);

	async function rename(id: string, name: string) {
		await onRename(id, name);
		editing = null;
	}
</script>

<ul class="rows card">
	{#if !keys.ok}
		<li><p class="error" role="alert">{keys.error}</p></li>
	{/if}
	{#each list as key (key.id)}
		<li>
			{#if editing === key.id}
				<RenameField
					id={`key-${key.id}`}
					label="Passkey name"
					value={key.name ?? ''}
					onSave={(name) => rename(key.id, name)}
					onCancel={() => (editing = null)}
				/>
			{:else}
				<span class="what">
					<strong>{key.name || 'Passkey'}</strong>
					<span class="hint text-sm">Added {day(iso(key.createdAt))}</span>
					<!-- The last passkey stays: without it nobody could sign in to this account. -->
					{#if list.length < 2}
						<span class="hint text-sm">Your only passkey: add another before removing it.</span>
					{/if}
				</span>
				<span class="actions">
					<button type="button" onclick={() => (editing = key.id)} disabled={busy}>Rename</button>
					<button type="button" onclick={() => onRemove(key.id)} disabled={busy || list.length < 2}>
						Remove
					</button>
				</span>
			{/if}
		</li>
	{/each}
	<li>
		<button type="button" class="primary" onclick={onAdd} disabled={busy}>Add a passkey</button>
	</li>
</ul>
