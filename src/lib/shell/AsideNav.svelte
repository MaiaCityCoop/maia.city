<script lang="ts">
	// I-196: the one sub-nav of an aside: tabs, rooms and filters alike. A heading, then one row per
	// choice with its count; the chosen one is marked. Picking one on a phone closes the drawer.
	import AsideSection from './AsideSection.svelte';
	import { shell } from './slots.svelte';

	export type NavItem = {
		key: string;
		label: string;
		count?: number;
		on: boolean;
		pick: () => void;
	};
	let { heading, items }: { heading: string; items: NavItem[] } = $props();
	const pick = (i: NavItem) => {
		i.pick();
		shell.drawer = null;
	};
</script>

<AsideSection {heading} tag="nav" kind="aside-nav">
	<ul class="list">
		{#each items as i (i.key)}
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
			</li>
		{/each}
	</ul>
</AsideSection>

<style>
	ul {
		display: grid;
		gap: 0.15rem;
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
