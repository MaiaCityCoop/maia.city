<script lang="ts">
	import Card from './brand/Card.svelte';
	// I-189: every identity (human, agent, coop) with the accounts it speaks from, and what it
	// authored. Read-only like every view (G-5): linking an account, merging two identities or
	// splitting one off is asked of avenMAIA, who runs identity.link, identity.merge, identity.move.
	import { op, query } from './data.svelte';
	import { ago } from './format';
	import AsideMeta from './shell/AsideMeta.svelte';
	import AsideNav from './shell/AsideNav.svelte';
	import { useShell } from './shell/slots.svelte';
	import { subtypeLabel } from './artifacts';
	import {
		KIND_LABEL,
		KINDS,
		PLATFORM_LABEL,
		type IdentityKind,
		type Platform
	} from '../../api/shared';

	let {
		identity,
		onOpen,
		onClose,
		onArtifact
	}: {
		identity: string | null;
		onOpen: (id: string) => void;
		onClose: () => void;
		onArtifact: (id: string) => void;
	} = $props();

	type Account = {
		id: string;
		platform: Platform;
		handle: string;
		url: string | null;
		source: string;
	};
	type Identity = {
		id: string;
		kind: IdentityKind | null;
		name: string;
		note: string;
		created_at: string;
		accounts: Account[];
		authored: number;
		member_id: string | null;
	};
	type Full = Identity & {
		artifacts: {
			id: string;
			kind: string;
			subtype: string | null;
			title: string;
			created_at: string;
			platform: Platform;
			handle: string;
		}[];
	};
	type Filter = IdentityKind | 'unclassified' | 'all';

	// I-329: one query (data.svelte.ts): the identity when one is open, else the list.
	const got = query<{ one?: Full; all?: Identity[] }>(async () =>
		identity
			? { one: await op<Full>('identity.get', { id: identity }) }
			: { all: await op<Identity[]>('identity.list', {}) }
	);
	const all = $derived(got.value?.all ?? []);
	const one = $derived(got.value?.one ?? null);
	const loaded = $derived(got.value !== undefined || got.error !== null);
	const error = $derived(got.error);
	let filter = $state<Filter>('all');

	const FILTERS: { key: Filter; label: string }[] = [
		{ key: 'all', label: 'All' },
		...KINDS.map((k) => ({ key: k, label: `${KIND_LABEL[k]}s` })),
		{ key: 'unclassified', label: 'Unclassified' }
	];
	const matches = (i: Identity, f: Filter) =>
		f === 'all' || (f === 'unclassified' ? !i.kind : i.kind === f);
	const shown = $derived(all.filter((i) => matches(i, filter)));
	// I-196: a person's name is the top bar and their facts the right aside; the list's kinds are the
	// left aside; back is the bottom bar's.
	useShell(() =>
		identity
			? {
					title: one?.name ?? 'Identity',
					back: { to: 'identities', onclick: onClose },
					right: one ? facts : undefined
				}
			: { left: kinds }
	);
	const kindOf = (i: Identity) => (i.kind ? KIND_LABEL[i.kind] : 'Unclassified');
	const platform = (a: Account) => PLATFORM_LABEL[a.platform] ?? a.platform;
</script>

{#snippet accounts(list: Account[])}
	<ul class="accounts">
		{#each list as a (a.id)}
			<li>
				{#if a.url}
					<a class="account chip" href={a.url} target="_blank" rel="noopener noreferrer">
						<span class="platform text-xs">{platform(a)}</span>{a.handle}
					</a>
				{:else}
					<span class="account chip">
						<span class="platform text-xs">{platform(a)}</span>{a.handle}
					</span>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if error}
	<p class="error" role="alert">{error}</p>
{/if}

{#if identity}
	{#if one}
		<div class="cards">
			<Card>
				<h3 class="eyebrow">Accounts</h3>
				{@render accounts(one.accounts)}
			</Card>
			<Card>
				<h3 class="eyebrow">Authored</h3>
				<ul class="list authored">
					{#each one.artifacts as r (r.id)}
						<li>
							<button type="button" class="ref" onclick={() => onArtifact(r.id)}>
								<span class="chip">
									{r.subtype ? subtypeLabel(r.subtype) : r.kind}
								</span>{r.title}
								<span class="via hint text-sm">via {PLATFORM_LABEL[r.platform] ?? r.platform}</span>
							</button>
						</li>
					{:else}
						<li class="empty">Nothing yet.</li>
					{/each}
				</ul>
			</Card>
		</div>
		<p class="hint">
			Ask avenMAIA to link another account, merge this identity with another or split an account
			off.
		</p>
	{:else if loaded && !error}
		<p class="empty">Not found.</p>
	{:else if !error}
		<p class="empty" role="status">Loading...</p>
	{/if}
{:else}
	<p class="hint">
		Every author an artifact can name: people, agents and coops, each with the accounts it speaks
		from. Ask avenMAIA to add one, link an account, or merge two that are the same.
	</p>
	<ul class="list dotted" aria-busy={!loaded}>
		{#each shown as i (i.id)}
			<li class="identity">
				<button type="button" class="who" onclick={() => onOpen(i.id)}>
					<strong>{i.name}</strong>
					<span class="chip" class:unclassified={!i.kind}>{kindOf(i)}</span>
					{#if i.member_id}
						<span class="chip">member</span>
					{/if}
					{#if i.authored}
						<span class="hint text-sm">{i.authored} authored</span>
					{/if}
				</button>
				{@render accounts(i.accounts)}
			</li>
		{:else}
			{#if loaded}
				<li class="empty">No identities here.</li>
			{/if}
		{/each}
	</ul>
{/if}

{#snippet kinds()}
	<AsideNav
		heading="Kind"
		items={FILTERS.map((f) => ({
			key: f.key,
			label: f.label,
			count: all.filter((i) => matches(i, f.key)).length,
			on: filter === f.key,
			pick: () => (filter = f.key)
		}))}
	/>
{/snippet}

{#snippet facts()}
	{#if one}
		<AsideMeta
			heading="Identity"
			rows={[
				{ label: 'Kind', value: kindOf(one) },
				{ label: 'Member', value: one.member_id ? 'yes' : '' },
				{ label: 'Since', value: `${ago(one.created_at)} ago` },
				{ label: 'Note', value: one.note }
			]}
		/>
	{/if}
{/snippet}

<style>
	.cards {
		display: grid;
		gap: var(--card-gap);
	}
	h3 {
		margin: 0 0 0.5rem;
	}
	a.account {
		text-decoration: none;
	}
	.identity {
		padding: 0.8rem 0;
		overflow-wrap: anywhere;
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.unclassified {
		opacity: 0.7;
	}
	.accounts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin: 0.45rem 0 0;
		padding: 0;
		list-style: none;
	}
	.ref {
		overflow-wrap: anywhere;
	}
	.via {
		margin-left: 0.35rem;
	}
</style>
