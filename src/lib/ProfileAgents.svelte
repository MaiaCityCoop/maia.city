<script lang="ts">
	// I-449: one row per agent you approved, on the profile page. Profile.svelte owns the calls and the
	// rows' look.
	import { ago, day } from './format';
	import { iso, type Agent, type Part } from './profile-load';

	let {
		agents,
		busy,
		onDisconnect
	}: {
		/** null while the list loads. */
		agents: Part<Agent[]> | null;
		busy: boolean;
		onDisconnect: (client: string) => void;
	} = $props();
</script>

<ul class="rows card">
	{#if !agents}
		<li><span class="hint text-sm" role="status">Loading your agents…</span></li>
	{:else if !agents.ok}
		<li><p class="error" role="alert">{agents.error}</p></li>
	{:else}
		{#each agents.data as a (a.client)}
			<li>
				<span class="what">
					<strong>{a.name}</strong>
					<span class="hint text-sm">
						{[
							a.reach.length && `Reaches ${a.reach.join(', ')}`,
							a.approved && `approved ${day(iso(a.approved))}`,
							a.used && `active ${ago(iso(a.used))} ago`
						]
							.filter(Boolean)
							.join(' · ')}
					</span>
				</span>
				<button
					type="button"
					aria-label={`Disconnect ${a.name}`}
					onclick={() => onDisconnect(a.client)}
					disabled={busy}
				>
					Disconnect
				</button>
			</li>
		{:else}
			<li><span class="hint text-sm">No agent is connected.</span></li>
		{/each}
	{/if}
</ul>
