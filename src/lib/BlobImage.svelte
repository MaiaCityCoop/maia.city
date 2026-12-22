<script lang="ts">
	// One stored image (a thumbnail or the original), read the one way blobs are read
	// (blob.url): a link handed in is tried first; when it fails (expired) a fresh one is asked for
	// once; then the fallback shows, never a broken image.
	import type { Snippet } from 'svelte';
	import { nextSrc } from './blob-src';
	import { blobUrl } from './blobs';

	let {
		hash,
		url = null,
		alt,
		class: cls = '',
		loading = 'eager',
		fallback
	}: {
		hash: string;
		url?: string | null;
		alt: string;
		class?: string;
		loading?: 'eager' | 'lazy';
		/** What shows while there is no picture yet, or none could be loaded. */
		fallback?: Snippet;
	} = $props();

	/** A link asked of live after the handed one failed, or when none was handed. */
	let fresh = $state<string | null>(null);
	let failures = $state(0);
	let failed = $state(false);
	// The handed link draws at once (also when rendered on the server); a fresh one replaces it.
	const src = $derived(failed ? null : (fresh ?? (failures === 0 ? url : null)));

	const next = async () => {
		const got = await nextSrc(hash, failures, blobUrl);
		if (got) fresh = got;
		else failed = true;
	};

	$effect(() => {
		if (url || failures) return;
		failures = 1;
		void next();
	});

	const broke = () => {
		failures++;
		fresh = null;
		void next();
	};
</script>

{#if src}
	<img {src} {alt} class={cls} {loading} onerror={broke} />
{:else if fallback}
	{@render fallback()}
{/if}
