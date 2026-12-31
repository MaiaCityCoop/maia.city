<script lang="ts">
	// The files of one shelf, newest first, a page at a time.
	import Button from '../brand/Button.svelte';
	import { onMount } from 'svelte';
	import { action, op } from '../data.svelte';
	import FileCard from './FileCard.svelte';
	import type { FileType, StoredFile } from './files';

	let { type, tag, onOpen }: { type: FileType; tag: string | null; onOpen: (id: string) => void } =
		$props();

	const PAGE = 48;
	let files = $state.raw<StoredFile[]>([]);
	let more = $state(false);

	const load = action(async (from: number) => {
		const page = await op<StoredFile[]>('blob.library', {
			...{ type, tag: tag ?? undefined },
			...{ limit: PAGE, cursor: String(from) }
		});
		files = from ? [...files, ...page] : page;
		more = page.length === PAGE;
	});
	onMount(() => void load.run(0));
</script>

{#if load.error}
	<p class="error" role="alert">{load.error}</p>
{/if}
<ul class="grid list" aria-busy={load.busy}>
	{#each files as file (file.hash)}
		<FileCard {file} onOpen={() => onOpen(file.artifact ?? file.hash)} />
	{:else}
		<li class="empty">{load.busy ? 'Loading…' : 'Nothing here.'}</li>
	{/each}
</ul>
{#if more}
	<p class="centered">
		<Button onclick={() => load.run(files.length)} disabled={load.busy}>Show more</Button>
	</p>
{/if}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(230px, 100%), 1fr));
		gap: var(--card-gap);
	}
	p {
		margin: var(--space-6) 0 0;
	}
</style>
