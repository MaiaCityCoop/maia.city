<script lang="ts" generics="T">
	// I-474: a view fetched when it is opened (its own chunk). Offline, or in a tab open across a
	// release (the old file answers 404), it says so and offers a retry instead of breaking the app.
	// The retry follows retryView (release.ts): a fresh page after a release, else the file again.
	import type { Snippet } from 'svelte';
	import { updated } from '$app/state';
	import { reloadBusy, retryView } from './release';

	let { load, children }: { load: () => Promise<{ default: T }>; children: Snippet<[T]> } =
		$props();
	const busy = reloadBusy();
	let attempt = $state(0);
	const view = $derived.by(() => {
		void attempt;
		return load();
	});
	async function retry() {
		await retryView({
			check: () => updated.check(),
			busy: busy(),
			reload: () => location.reload(),
			again: () => attempt++
		});
	}
</script>

{#await view}
	<p class="empty" role="status">Loading…</p>
{:then loaded}
	{@render children(loaded.default)}
{:catch}
	<div class="error" role="alert">
		<p>This view could not load. You may be offline, or a new version is out.</p>
		<button type="button" onclick={retry}>Try again</button>
	</div>
{/await}
