<script lang="ts">
	// One stored file that is on nobody's list: its preview, what uses it and how it was made.
	import { openBlob } from '../blobs';
	import Button from '../brand/Button.svelte';
	import Card from '../brand/Card.svelte';
	import { op, query } from '../data.svelte';
	import { ago, bytes } from '../format';
	import Icon from '../Icon.svelte';
	import AsideMeta from '../shell/AsideMeta.svelte';
	import { useShell } from '../shell/slots.svelte';
	import { formatOf, isInvoice, type StoredFile } from './files';
	import Preview from './Preview.svelte';

	let { hash, onClose }: { hash: string; onClose: () => void } = $props();

	type Recipe = { hash: string; how: string | null; model: string | null; input: unknown };
	const found = query(async () => {
		const [file] = await op<StoredFile[]>('blob.library', { q: hash, limit: 1 });
		return file ?? null;
	});
	const made = query(async () => {
		const { recipes } = await op<{ recipes: Recipe[] }>('engine.recipes', { hash });
		return recipes.find((r) => r.hash === hash) ?? null;
	});
	const file = $derived(found.value);
	const name = $derived(file?.name ?? (file ? formatOf(file.content_type) : 'File'));
	const how = $derived(
		made.value?.how ?? (made.value?.model ? JSON.stringify(made.value.input, null, 2) : null)
	);
	useShell(() => ({
		title: name,
		back: { to: 'artifacts', onclick: onClose },
		right: file ? details : undefined
	}));
</script>

{#if found.error}
	<p class="error" role="alert">{found.error}</p>
{:else if file}
	<div class="cards">
		<Card>
			{#if isInvoice(file)}
				<p class="empty flush">
					An invoice is private: whoever it belongs to finds it under Membership.
				</p>
			{:else}
				<Preview {hash} type={file.content_type} {name} size={file.size} />
				<p class="get">
					<Button variant="primary" onclick={() => openBlob(hash)}>
						Download <Icon name="arrow" size={16} />
					</Button>
				</p>
			{/if}
		</Card>
		{#if how}
			<Card>
				<h3 class="eyebrow">How it was made{made.value?.model ? ` (${made.value.model})` : ''}</h3>
				<pre class="text-sm">{how}</pre>
			</Card>
		{/if}
	</div>
{:else}
	<p class="empty flush" role="status">{found.loading ? 'Loading…' : 'This file is gone.'}</p>
{/if}

{#snippet details()}
	{#if file}
		<AsideMeta
			heading="File"
			rows={[
				{ label: 'Tags', value: file.tags.join(', ') },
				{ label: 'Used in', value: file.films.join(', ') },
				{ label: 'Format', value: formatOf(file.content_type) },
				{ label: 'Size', value: bytes(file.size) },
				{ label: 'Added', value: `${ago(file.created_at)} ago` },
				{ label: 'BLAKE3', value: file.hash }
			]}
		/>
	{/if}
{/snippet}

<style>
	.cards {
		display: grid;
		gap: var(--card-gap);
	}
	.get {
		margin: var(--space-4) 0 0;
	}
	h3 {
		margin: 0 0 var(--space-3);
	}
	pre {
		margin: 0;
		max-height: 50vh;
		overflow: auto;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
