<script lang="ts">
	// One artifact, the same everywhere: an icon for its kind, its title, and where it opens.
	import Icon, { type IconName } from './Icon.svelte';
	import { openBlob } from './blobs';
	import { artifactHref, type Artifact } from './intents.svelte';

	let { artifact: r }: { artifact: Artifact } = $props();

	const icon = $derived<IconName>(r.blob_hash || r.kind === 'file' ? 'file' : 'link');
	const href = $derived(artifactHref(r));
	const label = $derived(r.title);

	const open = () => openBlob(r.blob_hash!);
</script>

{#if href}
	<a
		class="chip radius-pill text-source"
		{href}
		target="_blank"
		rel="noopener noreferrer"
		title={r.note || r.title}
	>
		<Icon name={icon} size={13} /><span>{label}</span>
	</a>
{:else if r.blob_hash}
	<button
		type="button"
		class="chip radius-pill text-source"
		onclick={open}
		title={r.note || r.title}
		aria-label={`Open ${r.title}`}
	>
		<Icon name={icon} size={13} /><span>{label}</span>
	</button>
{/if}

<style>
	.chip {
		font-weight: inherit;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		max-width: 100%;
		padding: 0.15rem 0.55rem;
		border: 1px solid var(--line);
		background: var(--card-2);
		color: var(--ink);
		text-decoration: none;
		cursor: pointer;
	}
	.chip span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	a.chip:hover,
	button.chip:hover {
		border-color: var(--ink);
	}
</style>
