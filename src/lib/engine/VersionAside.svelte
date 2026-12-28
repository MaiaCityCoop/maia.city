<script lang="ts">
	// The one version history and branch switcher of the engine, the right aside of every app that
	// shows a versioned document. It knows nothing of what is in them: a program, an asset, a world
	// and a film have the same branches, versions and comparisons. It only chooses what is shown;
	// branches, versions and merges are made by agents through the ops (Samuel, 2026-12-28).
	import { type DocRef, MAIN, type Version } from '../../../api/shared';
	import { op, query } from '../data.svelte';
	import { ago } from '../format';
	import AsideSection from '../shell/AsideSection.svelte';
	import Chips from './Chips.svelte';
	import Changes from './Changes.svelte';
	import VersionRow from './VersionRow.svelte';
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
	const beside = $derived(viewed.against && viewed.against.doc === id ? viewed.against.at : null);
</script>

{#if doc && id}
	{#if viewed.docs.length > 1}
		<AsideSection heading="Versions of" kind="aside-docs">
			<Chips
				label="Versions of"
				items={viewed.docs.map((d) => ({
					key: d.id,
					label: d.title,
					on: d.id === id,
					pick: () => (viewed.focus = d.id)
				}))}
			/>
		</AsideSection>
	{/if}
	<AsideSection heading="Branches" kind="aside-branches">
		<ul class="list">
			{#each refs as r (r.name)}
				<VersionRow
					label={r.name}
					note={r.fixed ? 'fixed' : ''}
					on={r.name === branch}
					compared={beside === r.name}
					pick={() => pick(r.name)}
					compare={r.version === now ? undefined : () => compare(r.name)}
				/>
			{/each}
		</ul>
		{#if read.error ?? steps.error}
			<p class="error text-sm" role="alert">{read.error ?? steps.error}</p>
		{/if}
	</AsideSection>
	<AsideSection heading={`History of ${branch}`} kind="aside-history">
		{#if steps.loading && !versions.length}
			<p class="empty text-sm flush" role="status">Loading…</p>
		{/if}
		<ol class="list">
			{#each versions as v (v.version)}
				<VersionRow
					label={v.message}
					note={`${v.agent ?? v.author} ${ago(v.at)}`}
					on={v.version === now}
					compared={beside === v.version}
					pick={() => pick(v.version)}
					compare={v.version === now ? undefined : () => compare(v.version)}
				/>
			{/each}
		</ol>
	</AsideSection>
	{#if beside && now}
		{@const older = versions.find((v) => v.version === beside)}
		{@const here = versions.find((v) => v.version === now)}
		<Changes
			{id}
			from={beside}
			to={now}
			names={[older?.message ?? beside, at === branch ? branch : (here?.message ?? 'here')]}
		/>
	{/if}
{/if}
