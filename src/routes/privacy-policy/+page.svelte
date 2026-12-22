<script lang="ts">
	import Legal from '#lib/Legal.svelte';
	// The policy's words are a file fetched with the page, not part of the app's JavaScript.
	// Our own static text, drawn as written.
	import policyUrl from '#lib/assets/privacy-policy.html?url';

	let policy = $state('');
	let failed = $state(false);
	fetch(policyUrl)
		.then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
		.then(
			(t) => (policy = t),
			() => (failed = true)
		);
</script>

<Legal title="Privacy Policy">
	{#if failed}
		<p role="alert">The policy could not be loaded. Reload the page to try again.</p>
	{:else}
		<div aria-busy={!policy}>{@html policy}</div>
	{/if}
</Legal>
