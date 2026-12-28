<script lang="ts">
	// What differs from one version to another: settings by name, code by its lines.
	import type { Changes, Json } from '../../../api/shared';
	import { op, query } from '../data.svelte';
	import AsideSection from '../shell/AsideSection.svelte';

	let { id, from, to, names }: { id: string; from: string; to: string; names: [string, string] } =
		$props();
	const diff = query(() => op<Changes>('engine.diff', { id, from, to }));
	const said = (v: Json | undefined) => (v === undefined ? 'not set' : JSON.stringify(v));
	const none = $derived(diff.value && !diff.value.data.length && !diff.value.files.length);
</script>

<AsideSection heading={`From ${names[0]} to ${names[1]}`} kind="aside-changes">
	{#if diff.error}
		<p class="error text-sm" role="alert">{diff.error}</p>
	{:else if !diff.value}
		<p class="empty text-sm flush" role="status">Comparing…</p>
	{:else if none}
		<p class="empty text-sm flush">Nothing: both hold the same.</p>
	{:else}
		<ul class="list text-xs">
			{#each diff.value.data as c (c.path)}
				<li>
					<code class="path">{c.path}</code>
					<code class="out">{said(c.from)}</code>
					<code class="in">{said(c.to)}</code>
				</li>
			{/each}
			{#each diff.value.files as f (f.path)}
				<li>
					<code class="path">{f.path} ({f.change})</code>
					{#each f.hunks as h (h.line)}
						<span class="hint">line {h.line}</span>
						{#if h.out.length}
							<pre class="out">{h.out.join('\n')}</pre>
						{/if}
						{#if h.in.length}
							<pre class="in">{h.in.join('\n')}</pre>
						{/if}
					{/each}
				</li>
			{/each}
		</ul>
	{/if}
</AsideSection>

<style>
	li {
		display: grid;
		gap: 0.15rem;
		padding: var(--space-2) 0;
	}
	code,
	pre {
		font-family: var(--mono);
		overflow-wrap: anywhere;
	}
	pre {
		margin: 0;
		max-height: 16rem;
		overflow: auto;
	}
	.path {
		font-weight: 600;
	}
	.out,
	.in {
		padding: 0.1rem 0.4rem;
		border-radius: var(--radius-xs);
	}
	.out {
		background: color-mix(in srgb, var(--coral) 18%, transparent);
	}
	.in {
		background: color-mix(in srgb, var(--leaf) 16%, transparent);
	}
</style>
