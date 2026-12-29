<script lang="ts">
	// Saves the film as a video file, and says how far it is.
	import Button from '../brand/Button.svelte';
	import { playtime } from '../format';
	import type { Saving } from './saving.svelte';

	let { saving, start }: { saving: Saving; start: () => void } = $props();
	const share = $derived(saving.all ? Math.floor((saving.done / saving.all) * 100) : 0);
	const high = $derived(saving.form?.size[1] === 2160 ? '4K' : '1080p');
</script>

<div class="save">
	{#if saving.busy}
		<progress max="100" value={share} aria-label="How much of the film is saved"></progress>
		<p class="text-sm" role="status">
			{#if saving.done}
				{share}% saved{saving.left === null ? '' : `, about ${playtime(saving.left)} left`}. Keep
				this page open.
			{:else}
				Getting the film ready…
			{/if}
		</p>
		<Button onclick={() => saving.stop()}>Stop saving</Button>
	{:else}
		{#if saving.form}
			<Button onclick={start}>Save as {high} video</Button>
		{:else if saving.form === null}
			<p class="text-sm">This browser cannot save a film as a video.</p>
		{/if}
		{#if saving.file}
			<a href={saving.file.url} download={saving.file.name}>Download {saving.file.name}</a>
		{/if}
	{/if}
	{#if saving.error}
		<p class="error" role="alert">{saving.error}</p>
	{/if}
</div>

<style>
	.save {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
	p {
		margin: 0;
		font-variant-numeric: tabular-nums;
	}
	progress {
		flex: 1 1 8rem;
		accent-color: var(--leaf);
	}
</style>
