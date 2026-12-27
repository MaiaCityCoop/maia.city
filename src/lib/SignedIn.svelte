<script lang="ts">
	// A page of its own for everyone with an account. What is inside loads only once somebody is
	// signed in; everyone else gets the one sign-in first.
	import { onMount, type Snippet } from 'svelte';
	import { redeemHandoff } from './api';
	import Auth from './Auth.svelte';
	import Card from './brand/Card.svelte';
	import { arrive } from './arrive';
	import { boot, rememberedMe, whoIs } from './session';

	let { children }: { children: Snippet } = $props();

	// A remembered profile opens the page before the server answers, as on the front page.
	let me = $state(rememberedMe());
	let asking = $state(true);

	async function ask() {
		me = await whoIs(me);
		asking = false;
	}

	async function signedIn() {
		me = await arrive(boot);
	}

	onMount(async () => {
		await redeemHandoff();
		await ask();
	});
</script>

{#if me}
	{@render children()}
{:else}
	<main>
		{#if asking}
			<p role="status">Loading…</p>
		{:else}
			<Card><Auth onSignedIn={signedIn} /></Card>
		{/if}
	</main>
{/if}

<style>
	main {
		display: grid;
		align-content: center;
		justify-content: center;
		grid-template-columns: min(30rem, 100%);
		padding: var(--space-5);
	}
</style>
