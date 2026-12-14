<script lang="ts">
	// I-449: one row per agent you approved, on the profile page. Profile.svelte owns the calls and the
	// rows' look; what a button failed with is said at its row.
	import { action } from './data.svelte';
	import { ago, day } from './format';
	import { AGENTS_ON_LIVE, iso, type Agent, type Part } from './profile-load';

	let {
		agents,
		onChange,
		onRetry
	}: {
		/** null while the list loads. */
		agents: Part<Agent[]> | null;
		onChange: (what: 'confirm' | 'disconnect', client: string) => Promise<void>;
		onRetry: () => Promise<void>;
	} = $props();

	let asked = $state('');
	const change = action((what: 'confirm' | 'disconnect', client: string) => {
		asked = client;
		return onChange(what, client);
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
					{#if !a.confirmed}
						<span class="hint text-sm">
							The app chose this name itself. Confirm it only if you connected this app: a confirmed
							Claude may also dream for the brain.
						</span>
					{/if}
					{#if change.error && asked === a.client}
						<span class="error text-sm" role="alert">{change.error}</span>
					{/if}
				</span>
				<span class="actions">
					{#if !a.confirmed}
						<button
							type="button"
							aria-label={`Confirm the name ${a.name}`}
							onclick={() => change.run('confirm', a.client)}
							disabled={change.busy}
						>
							Confirm name
						</button>
					{/if}
					<button
						type="button"
						aria-label={`Disconnect ${a.name}`}
						onclick={() => change.run('disconnect', a.client)}
						disabled={change.busy}
					>
						Disconnect
					</button>
				</span>
			</li>
		{:else}
			<li><span class="hint text-sm">No agent is connected.</span></li>
		{/each}
	{/if}
</ul>
