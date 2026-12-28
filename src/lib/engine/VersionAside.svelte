<script lang="ts">
	// The one version history and branch switcher of the engine, the right aside of every app that
	// shows a versioned document. It knows nothing of what is in them: a program, an asset, a world
	// and a film have the same branches, versions, comparisons and merges.
	import { type DocRef, MAIN, type Version } from '../../../api/shared';
	import Button from '../brand/Button.svelte';
	import { action, op, query } from '../data.svelte';
	import { ago } from '../format';
	import AsideNav from '../shell/AsideNav.svelte';
	import AsideSection from '../shell/AsideSection.svelte';
	import BranchName from './BranchName.svelte';
	import Changes from './Changes.svelte';
	import Merge from './Merge.svelte';
	import type { Viewed } from './viewed.svelte';

	let { viewed }: { viewed: Viewed } = $props();
	const doc = $derived(viewed.doc);
	const id = $derived(doc?.id ?? null);
	const at = $derived(id ? viewed.at(id) : MAIN);

	const read = query(
		() => (id ? op<{ refs: DocRef[] }>('engine.read', { id }) : Promise.resolve(null)),
		{ every: 5_000 }
	);
	const refs = $derived(read.value?.refs ?? []);
	/** The branch whose history is listed: the one in view, or the last one that was. */
	let chosen = $state<Record<string, string>>({});
	const branch = $derived(refs.some((r) => r.name === at) ? at : ((id && chosen[id]) ?? MAIN));
	const ref = $derived(refs.find((r) => r.name === branch));
	const head = $derived(ref?.version);
	const now = $derived(doc?.version);

	const steps = query(() =>
		id && head
			? op<Version[]>('engine.history', { id, at: branch, limit: 50 })
			: Promise.resolve([])
	);
	const versions = $derived(steps.value ?? []);

	function pick(name: string) {
		if (!id) return;
		if (refs.some((r) => r.name === name)) chosen = { ...chosen, [id]: name };
		else chosen = { ...chosen, [id]: branch };
		// The newest version of a branch is the branch itself: it goes on when the branch does.
		viewed.pick(id, name === head ? branch : name);
	}
	const compare = (version: string) => {
		if (!id) return;
		const same = viewed.against?.doc === id && viewed.against.at === version;
		viewed.against = same ? null : { doc: id, at: version };
	};
	const changed = () => Promise.all([read.reload(), steps.reload(), viewed.reload()]);
	const revert = action(async () => {
		await op('engine.revert', { id, branch, to: now });
		await changed();
		pick(branch);
	});
	async function branchOff(name: string) {
		await op('engine.branch', { id, name, at: now });
		await changed();
		pick(name);
	}
	const beside = $derived(viewed.against && viewed.against.doc === id ? viewed.against.at : null);
</script>

{#if doc && id}
	{#if viewed.docs.length > 1}
		<AsideNav
			heading="Versions of"
			items={viewed.docs.map((d) => ({
				key: d.id,
				label: d.title,
				on: d.id === id,
				pick: () => (viewed.focus = d.id)
			}))}
		/>
	{/if}
	<AsideNav
		heading="Branches"
		items={refs.map((r) => ({
			key: r.name,
			label: r.fixed ? `${r.name} (fixed)` : r.name,
			on: r.name === branch,
			pick: () => pick(r.name)
		}))}
	/>
	{#key id}
		<BranchName onSave={branchOff} />
	{/key}
	{#if read.error ?? steps.error}
		<p class="error text-sm" role="alert">{read.error ?? steps.error}</p>
	{/if}
	{#if branch !== MAIN && ref && at === branch}
		<Merge {id} from={branch} onDone={changed} />
	{/if}

	<AsideSection heading={`History of ${branch}`} kind="aside-history">
		{#if steps.loading && !versions.length}
			<p class="empty text-sm flush" role="status">Loading…</p>
		{/if}
		<ol class="list">
			{#each versions as v (v.version)}
				<li class="radius-sm" class:on={v.version === now}>
					<button
						type="button"
						class="ghost what"
						aria-current={v.version === now ? 'true' : undefined}
						onclick={() => pick(v.version)}
					>
						<span class="text-sm">{v.message}</span>
						<span class="hint text-xs">
							{v.agent ? `${v.agent} for ${v.author}` : v.author} · {ago(v.at)}
						</span>
					</button>
					{#if v.version !== now}
						<button
							type="button"
							class="ghost with text-xs"
							aria-pressed={beside === v.version}
							aria-label={`Compare with ${v.message}`}
							onclick={() => compare(v.version)}
						>
							{beside === v.version ? 'Close' : 'Compare'}
						</button>
					{/if}
				</li>
			{/each}
		</ol>
		{#if now && head && now !== head && !ref?.fixed}
			<Button small disabled={revert.busy} onclick={() => revert.run()}>
				Bring this version back on {branch}
			</Button>
			{#if revert.error}
				<p class="error text-sm" role="alert">{revert.error}</p>
			{/if}
		{/if}
	</AsideSection>

	{#if refs.length > 1}
		<AsideNav
			heading="Compare with a branch"
			items={refs
				.filter((r) => r.version !== now)
				.map((r) => ({
					key: r.name,
					label: r.name,
					on: beside === r.name,
					pick: () => compare(r.name)
				}))}
		/>
	{/if}
	{#if beside && now}
		<Changes {id} from={beside} to={now} />
	{/if}
{/if}

<style>
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	li.on {
		background: var(--paper);
	}
	.what {
		flex: 1;
		min-width: 0;
		display: grid;
		padding: 0.4rem 0.7rem;
		overflow-wrap: anywhere;
	}
	.with {
		padding: 0.4rem;
		color: var(--ink-2);
	}
</style>
