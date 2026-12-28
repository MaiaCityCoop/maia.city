<script lang="ts" module>
	/** A setting that can be tried at once and kept as a version. */
	export type DialRow = {
		path: string;
		label: string;
		min: number;
		max: number;
		step: number;
		value: number;
	};
</script>

<script lang="ts">
	// Settings of one document: a change shows at once, for this page alone, until it is saved as a
	// version on the branch in view.
	import { type Conflict, MAIN } from '../../../api/shared';
	import Button from '../brand/Button.svelte';
	import { action, op } from '../data.svelte';
	import AsideSection from '../shell/AsideSection.svelte';
	import Slider from './Slider.svelte';
	import type { Viewed } from './viewed.svelte';

	let {
		viewed,
		id,
		heading,
		rows
	}: { viewed: Viewed; id: string; heading: string; rows: DialRow[] } = $props();
	const tried = $derived(viewed.tried[id] ?? {});
	const mine = $derived(rows.filter((r) => tried[r.path] !== undefined));
	/** A version in the past is not a branch: what is tried there has nowhere to go yet. */
	const branch = $derived(viewed.at(id).includes('@') ? null : viewed.at(id));

	const save = action(async () => {
		const message = `${heading}: ${mine.map((r) => `${r.label} ${tried[r.path]}`).join(', ')}`;
		const set = mine.map((r) => ({ path: r.path, value: tried[r.path] }));
		const done = await op<{ conflicts: Conflict[] }>('engine.edit', {
			id,
			branch: branch ?? MAIN,
			message: message.slice(0, 500),
			set
		});
		if (done.conflicts.length) throw new Error('Someone changed the same just now. Look again.');
		await viewed.reload();
		viewed.forget(id);
	});
</script>

<AsideSection {heading} kind="aside-dials">
	<div class="dials">
		{#each rows as r (r.path)}
			<Slider
				label={r.label}
				min={r.min}
				max={r.max}
				step={r.step}
				value={tried[r.path] ?? r.value}
				onValue={(value) => viewed.try(id, r.path, value)}
			/>
		{:else}
			<p class="empty text-sm flush">No settings.</p>
		{/each}
	</div>
	{#if mine.length}
		{#if branch}
			<Button small variant="primary" disabled={save.busy} onclick={() => save.run()}>
				Save on {branch}
			</Button>
		{:else}
			<p class="hint text-sm">Make a branch from this version to save on.</p>
		{/if}
		<Button small disabled={save.busy} onclick={() => viewed.forget(id)}>Undo</Button>
	{/if}
	{#if save.error}
		<p class="error text-sm" role="alert">{save.error}</p>
	{/if}
</AsideSection>

<style>
	.dials {
		display: grid;
		gap: var(--space-3);
	}
	p {
		margin: 0;
	}
</style>
