<script lang="ts">
	// The one sub-nav of an aside: tabs, rooms and filters alike. A heading, then one row per
	// choice with its count; the chosen one is marked. Picking one on a phone closes the drawer.
	import AsideSection from './AsideSection.svelte';
	import { shell } from './slots.svelte';

	export type NavItem = {
		key: string;
		label: string;
		count?: number;
		on: boolean;
		pick: () => void;
		/** What can be chosen within it, listed under it. */
		inside?: NavItem[];
	};
	let { heading, items }: { heading: string; items: NavItem[] } = $props();
	const pick = (i: NavItem) => {
		i.pick();
		shell.drawer = null;
	};
</script>

<AsideSection {heading} tag="nav" kind="aside-nav"> {@render rows(items)} </AsideSection>

{#snippet rows(all: NavItem[])}
	<ul class="list">
		{#each all as i (i.key)}
			<li>
				<button
					type="button"
					class="ghost"
					class:on={i.on}
					aria-current={i.on ? 'true' : undefined}
					onclick={() => pick(i)}
				>
					<span>{i.label}</span>
					{#if i.count !== undefined}
						<small>{i.count}</small>
					{/if}
				</button>
				{#if i.inside?.length}
					{@render rows(i.inside)}
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<style>
	ul {
		display: grid;
		gap: 0.15rem;
	}
	ul ul {
		margin: 0.15rem 0 0.4rem 0.7rem;
		padding-left: 0.4rem;
		border-left: 1px solid var(--sand-2);
		font-size: var(--text-sm);
	}
	button {
		width: 100%;
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.6rem;
		padding: 0.45rem 0.7rem;
	}
	small {
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
</style>
