<script lang="ts">
	// I-449: one row per agent you approved, on the profile page. Profile.svelte owns the calls and the
	// rows' look; what a Disconnect failed with is said at its row.
	import { action } from './data.svelte';
	import { ago, day } from './format';
	import { AGENTS_ON_LIVE, iso, type Agent, type Part } from './profile-load';

	let {
		agents,
		onDisconnect,
		onRetry
	}: {
		/** null while the list loads. */
		agents: Part<Agent[]> | null;
		onDisconnect: (client: string) => Promise<void>;
		onRetry: () => Promise<void>;
	} = $props();

	let asked = $state('');
	const disconnect = action((client: string) => {
		asked = client;
		return onDisconnect(client);
	});
	const retry = action(() => onRetry());
</script>

<ul class="rows card">
	{#if !agents}
		<li><span class="hint text-sm" role="status">Loading your agents…</span></li>
	{:else if !agents.ok}
		<li>
			{#if agents.error === AGENTS_ON_LIVE}
				<span class="hint text-sm">{agents.error}</span>
			{:else}
				<p class="error" role="alert">{agents.error}</p>
				<button type="button" onclick={() => retry.run()} disabled={retry.busy}>Try again</button>
			{/if}
		</li>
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
					{#if disconnect.error && asked === a.client}
						<span class="error text-sm" role="alert">{disconnect.error}</span>
					{/if}
				</span>
				<button
					type="button"
					aria-label={`Disconnect ${a.name}`}
					onclick={() => disconnect.run(a.client)}
					disabled={disconnect.busy}
				>
					Disconnect
				</button>
			</li>
		{:else}
			<li><span class="hint text-sm">No agent is connected.</span></li>
		{/each}
	{/if}
</ul>
