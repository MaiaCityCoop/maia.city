<script lang="ts">
	import { ENV_NAME, signInWithPasskey } from '#lib/api.ts';
	import AuthCard from '#lib/AuthCard.svelte';
	import { action } from '#lib/data.svelte.ts';
	import SignPolicy from '#lib/SignPolicy.svelte';

	let signedIn = $state(false);
	const login = action(async () => {
		await signInWithPasskey();
		signedIn = true;
	});
</script>

<svelte:head>
	<title>Live verification policy · Maia City</title>
</svelte:head>

<AuthCard error={login.error}>
	<h1 class="text-xl">Live verification policy</h1>
	{#if ENV_NAME !== 'live'}
		<p>Policy review is available only on Live.</p>
	{:else if signedIn}
		<p>
			Compare the runner, base, policy digest and gate changes with the reviewed installation
			record.
		</p>
		<p>Keep ordinary writes paused until the operator verifies the signed policy on Live.</p>
		<SignPolicy />
	{:else}
		<p>
			Sign in with an existing administrator passkey to review the pending policy. Signing requires
			a separate confirmation.
		</p>
		<button type="button" class="primary" onclick={() => login.run()} disabled={login.busy}>
			{login.busy ? 'Signing in…' : 'Sign in with passkey'}
		</button>
	{/if}
</AuthCard>
