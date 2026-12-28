<script lang="ts">
	// Brings a branch into main. Where both changed the same place it says so, with both sides, and
	// changes nothing until someone has chosen.
	import { type Conflict, MAIN } from '../../../api/shared';
	import Button from '../brand/Button.svelte';
	import { action, op } from '../data.svelte';
	import AsideSection from '../shell/AsideSection.svelte';

	let { id, from, onDone }: { id: string; from: string; onDone: () => Promise<unknown> } = $props();
	type Take = 'into' | 'from' | 'both';
	type Done = { merged: boolean; conflicts: Conflict[] };
	const merge = action(async (take?: Take) => {
		const done = await op<Done>('engine.merge', { id, from, take });
		if (done.merged) await onDone();
		return done;
	});
	let last = $state<Done | null>(null);
	const run = async (take?: Take) => {
		last = (await merge.run(take)) ?? null;
	};
	const open = $derived(last && !last.merged ? last.conflicts : []);
</script>

<AsideSection heading={`${from} into ${MAIN}`} kind="aside-merge">
	{#if open.length}
		<p class="text-sm" role="alert">
			Both changed the same place. Nothing is merged yet: which side is right?
		</p>
		<ul class="list text-sm">
			{#each open as c (c.path)}
				<li>
					<code>{c.path}</code>
					<span>{MAIN}: <code>{c.into}</code></span>
					<span>{from}: <code>{c.from}</code></span>
				</li>
			{/each}
		</ul>
		<Button small disabled={merge.busy} onclick={() => run('into')}>Keep {MAIN}</Button>
		<Button small disabled={merge.busy} onclick={() => run('from')}>Take {from}</Button>
	{:else}
		<Button small disabled={merge.busy} onclick={() => run()}>Merge into {MAIN}</Button>
		{#if last}
			<p class="hint text-sm" role="status">
				{last.merged ? `Merged into ${MAIN}.` : `${MAIN} has all of it already.`}
			</p>
		{/if}
	{/if}
	{#if merge.error}
		<p class="error text-sm" role="alert">{merge.error}</p>
	{/if}
</AsideSection>

<style>
	li {
		display: grid;
		padding: var(--space-2) 0;
		overflow-wrap: anywhere;
	}
	p {
		margin: 0 0 var(--space-2);
	}
</style>
