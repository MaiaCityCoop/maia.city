<script lang="ts" generics="T extends Component<any>">
	// I-474: a view fetched when it is opened (its own chunk). Offline, or in a tab open across a
	// release (the old file answers 404), it says so and offers a retry instead of breaking the app.
	// The retry follows retryView (release.ts): a fresh page after a release, else the file again.
	// A view is drawn with its props, or by children when the page spells its markup out.
	// quiet (I-473): nothing is said while it loads; a failure still says so and offers a retry.
	import type { Component, ComponentProps, Snippet } from 'svelte';
	import { updated } from '$app/state';
	import { reloadBusy, retryView } from './release';

	let {
		load,
		props,
		quiet = false,
		children
	}: {
		load: () => Promise<{ default: T }>;
		props?: ComponentProps<T>;
		quiet?: boolean;
		children?: Snippet<[T]>;
	} = $props();
	const busy = reloadBusy();
	let attempt = $state(0);
	const view = $derived.by(() => {
		void attempt;
		return load();
	});
	async function retry() {
		await retryView({
			check: () => updated.check(),
			busy,
			reload: () => location.reload(),
			again: () => attempt++
		});
	}
</script>

{#await view}
	{#if !quiet}
		<p class="empty" role="status">Loading…</p>
	{/if}
{:then loaded}
	{#if children}
		{@render children(loaded.default)}
	{:else}
		<loaded.default {...props as ComponentProps<T>} />
	{/if}
{:catch}
	<div class="error" role="alert">
		{#if updated.current && busy()}
			<!-- A new release is out, but a reload now would lose the open chat. -->
			<p>A new version is out. Close the chat, then try again to load it.</p>
		{:else}
			<p>This view could not load. You may be offline, or a new version is out.</p>
		{/if}
		<button type="button" onclick={retry}>Try again</button>
	</div>
{/await}
