<script lang="ts">
	// Signing in, for whoever has an account. A new one begins with the first nomination
	// (league/Nominate.svelte).
	import { resolve } from '$app/paths';
	import { action } from './data.svelte';
	import { SIGNIN, signInWithPasskey, startHandoff } from './api';
	import Button from './brand/Button.svelte';

	let { onSignedIn }: { onSignedIn: () => void | Promise<void> } = $props();
	const auth = action(async () => {
		await signInWithPasskey();
		await onSignedIn();
	});
</script>

<section class="auth">
	<h2 class="text-2xl">Welcome back</h2>
	{#if SIGNIN === 'handoff'}
		<p>Your account lives on maia.city. Sign in there and you come straight back here.</p>
		<Button variant="primary" onclick={startHandoff}>Sign in on Maia City</Button>
	{:else}
		<p>Your device keeps your key. No password.</p>
		<Button variant="primary" onclick={() => auth.run()} disabled={auth.busy}>
			Sign in with this device
		</Button>
		<p class="text-md">
			New here? <a href={`${resolve('/')}?v=nominate`}>Nominate a startup</a> and you are in.
		</p>
	{/if}
	{#if auth.error}
		<p class="error" role="alert">{auth.error}</p>
	{/if}
</section>

<style>
	.auth {
		display: grid;
		justify-items: start;
		gap: var(--space-4);
	}
	a {
		text-decoration-color: currentColor;
	}
	h2,
	p {
		margin: 0;
	}
</style>
