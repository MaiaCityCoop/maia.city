<script lang="ts">
	import { action } from './data.svelte';
	import { authClient, refreshToken, SIGNIN, startHandoff } from './api';
	import Button from './brand/Button.svelte';

	let { onSignedIn }: { onSignedIn: () => void | Promise<void> } = $props();

	let name = $state('');
	// Signing in or up is one action (data.svelte.ts): busy while it runs, its error kept.
	const auth = action(async (call: () => Promise<{ error: { message?: string } | null }>) => {
		const res = await call();
		if (res.error) throw new Error(res.error.message ?? 'That did not work. Try again.');
		// The next token belongs to whoever signed in now; busy until they are inside.
		refreshToken();
		await onSignedIn();
	});
	const busy = $derived(auth.busy);

	// Name is the passkey's user name in the person's keychain (Samuel, not the site's name;
	// the site is the relying party, Maia City, already).
	const signUp = () =>
		auth.run(() =>
			authClient.passkey.addPasskey({ name: name.trim(), context: name, createSession: true })
		);
	const signIn = () => auth.run(() => authClient.signIn.passkey());
</script>

<section class="auth">
	{#if SIGNIN === 'handoff'}
		<h2 class="text-2xl">Welcome to Maia City</h2>
		<p class="hint">
			Your account lives on maia.city. Sign in there and you come straight back here.
		</p>
		<Button variant="primary" onclick={startHandoff}>Sign in on Maia City</Button>
	{:else}
		<h2 class="text-2xl">Welcome to Maia City</h2>
		<form
			onsubmit={(e) => {
				e.preventDefault();
				signUp();
			}}
		>
			<label class="label" for="founder-name">New here? Tell us your name</label>
			<input
				id="founder-name"
				bind:value={name}
				placeholder="Your name"
				required
				maxlength="40"
				autocomplete="nickname"
			/>
			<Button type="submit" disabled={busy || !name.trim()}>Sign up</Button>
			<p class="hint text-sm">No password, no email. Your device keeps your key.</p>
		</form>

		<div class="known">
			<span class="label">Already have an account?</span>
			<Button onclick={signIn} disabled={busy}>Sign in with this device</Button>
		</div>
	{/if}

	{#if auth.error}
		<p class="error" role="alert">{auth.error}</p>
	{/if}
</section>

<style>
	.auth,
	form,
	.known {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.auth {
		gap: var(--space-5);
	}
	.known {
		padding-top: var(--space-5);
		background: var(--dots);
		background-position: 0 0;
	}
	h2 {
		margin: 0 var(--space-6) 0 0;
	}
	p {
		margin: 0;
	}
</style>
