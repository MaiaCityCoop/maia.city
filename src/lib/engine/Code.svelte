<script lang="ts">
	// The source and settings behind what is in view, to read. The document is the one the version
	// app has in view; agents write it through the ops.
	import type { Loaded } from '../../../api/shared';
	import Chips from './Chips.svelte';

	let { doc, open = false }: { doc: Loaded; open?: boolean } = $props();
	const files = $derived<Record<string, string>>({
		...doc.files,
		settings: JSON.stringify(doc.data, null, 2)
	});
	let chosen = $state('');
	const path = $derived(chosen in files ? chosen : Object.keys(files)[0]);
	const built = $derived.by(() => {
		if (!doc.build) return '';
		if (doc.build.ok === null) return 'not compiled yet';
		return doc.build.ok ? 'compiled' : 'does not compile';
	});
</script>

<details class="panel" {open}>
	<summary class="text-sm">
		Code and settings: {doc.title}
		{#if built}
			<span class="hint text-xs">{built}</span>
		{/if}
	</summary>
	<Chips
		label="File"
		items={Object.keys(files).map((p) => ({
			key: p,
			label: p,
			on: p === path,
			pick: () => (chosen = p)
		}))}
	/>
	<pre class="text-xs"><code>{files[path]}</code></pre>
</details>

<style>
	details {
		padding: var(--space-3) var(--space-4);
	}
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	details[open] summary {
		margin-bottom: var(--space-2);
	}
	pre {
		margin: var(--space-2) 0 0;
		max-height: 60dvh;
		overflow: auto;
		font-family: var(--mono);
		tab-size: 4;
	}
</style>
