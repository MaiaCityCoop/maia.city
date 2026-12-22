<script lang="ts">
	import Card from './brand/Card.svelte';
	import Button from './brand/Button.svelte';
	// I-449: one row per agent you approved, on the profile page. Profile.svelte owns the calls and the
	// rows' look; what a button failed with is said at its row.
	import { action } from './data.svelte';
	import { ago, day, short } from './format';
	import { AGENTS_ON_LIVE, iso, type Agent, type Part } from './profile-load';

	let {
		agents,
		onChange,
		onRetry
	}: {
		/** null while the list loads. */
		agents: Part<Agent[]> | null;
		onChange: (what: 'confirm' | 'disconnect', agent: Agent) => Promise<void>;
		onRetry: () => Promise<void>;
	} = $props();

	let asked = $state('');
	const change = action((what: 'confirm' | 'disconnect', agent: Agent) => {
		asked = agent.client;
		return onChange(what, agent);
	});
	const retry = action(() => onRetry());
</script>

<Card as="div"
	><ul class="rows list dotted">
		{#if !agents}
			<li><span class="hint text-sm" role="status">Loading your agents…</span></li>
		{:else if !agents.ok}
			<li>
				{#if agents.error === AGENTS_ON_LIVE}
					<span class="hint text-sm">{agents.error}</span>
				{:else}
					<p class="error" role="alert">{agents.error}</p>
					<Button small onclick={() => retry.run()} disabled={retry.busy}>Try again</Button>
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
								a.used && `active ${ago(iso(a.used))} ago`,
								a.answers_at.length && `signs in from ${a.answers_at.join(', ')}`,
								`id ${short(a.client)}`
							]
								.filter(Boolean)
								.join(' · ')}
						</span>
						{#if !a.confirmed}
							<span class="hint text-sm">
								It gave itself this name. Confirm it only if this is the app you connected.
							</span>
						{/if}
						{#if change.error && asked === a.client}
							<span class="error text-sm" role="alert">{change.error}</span>
						{/if}
					</span>
					<span class="actions">
						{#if !a.confirmed}
							<Button
								small
								aria-label={`Confirm the name ${a.name}`}
								onclick={() => change.run('confirm', a)}
								disabled={change.busy}
							>
								Confirm name
							</Button>
						{/if}
						<Button
							small
							aria-label={`Disconnect ${a.name}`}
							onclick={() => change.run('disconnect', a)}
							disabled={change.busy}
						>
							Disconnect
						</Button>
					</span>
				</li>
			{:else}
				<li><span class="hint text-sm">No agent is connected.</span></li>
			{/each}
		{/if}
	</ul></Card
>
