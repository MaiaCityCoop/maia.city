<script lang="ts">
	// The source behind what is in view, file by file; the aside's versions are those of the document
	// whose code is open here.
	import type { Loaded } from '../../../api/shared';
	import Button from '../brand/Button.svelte';

	let {
		docs,
		focus,
		onFocus
	}: { docs: Loaded[]; focus: string | null; onFocus: (id: string) => void } = $props();
	const doc = $derived(docs.find((d) => d.id === focus) ?? docs[0]);
	const files = $derived({ ...doc.files, settings: JSON.stringify(doc.data, null, 2) });
	let chosen = $state('');
	const path = $derived(chosen in files ? chosen : Object.keys(files)[0]);
	const built = $derived.by(() => {
		if (!doc.build) return '';
		if (doc.build.ok === null) return 'not compiled yet';
		return doc.build.ok ? 'compiled' : 'does not compile';
	});
</script>

<section class="panel" aria-label="Code">
	<div class="tabs" role="group" aria-label="Document">
		{#each docs as d (d.id)}
			<Button small aria-pressed={d.id === doc.id} onclick={() => onFocus(d.id)}>{d.title}</Button>
		{/each}
	</div>
	<div class="tabs" role="group" aria-label="File">
		{#each Object.keys(files) as p (p)}
			<button
				type="button"
				class="ghost text-sm file"
				class:on={p === path}
				aria-pressed={p === path}
				onclick={() => (chosen = p)}
			>
				{p}
			</button>
		{/each}
		{#if built}
			<span class="chip">{built}</span>
		{/if}
	</div>
	<pre class="text-xs"><code>{files[path as keyof typeof files]}</code></pre>
</section>

<style>
	section {
		padding: var(--space-4);
		display: grid;
		gap: var(--space-2);
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}
	.file {
		padding: 0.3rem 0.7rem;
		font-family: var(--mono);
	}
	pre {
		margin: 0;
		max-height: 60dvh;
		overflow: auto;
		font-family: var(--mono);
		tab-size: 4;
	}
</style>
