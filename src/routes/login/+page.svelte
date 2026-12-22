<script lang="ts">
	import Button from '#lib/brand/Button.svelte';
	import { onMount } from 'svelte';
	import { authClient, signInWithPasskey } from '#lib/api.ts';
	import AuthCard from '#lib/AuthCard.svelte';
	import { action } from '#lib/data.svelte.ts';
	import { continueAs, isOAuthRequest } from '#lib/oauth.ts';

	// An agent (e.g. Claude) wants to act as you. Sign in with your passkey, or continue
	// as the account you're already signed in with; then you approve on the next page.
	let name = $state<string | null>(null);
	let loading = $state(true);

	// On success the page goes on to consent, so busy stays until it has left (I-329: an action).
	let leaving = $state(false);
	const step = action(async (go: () => Promise<void>) => {
		await go();
		leaving = true;
	});
	const busy = $derived(step.busy || leaving);

	const signIn = () =>
		step.run(async () => {
			await signInWithPasskey();
			await continueAs();
		});

	onMount(async () => {
		if (!isOAuthRequest()) {
			location.href = '../';
			return;
		}
		const { data } = await authClient.getSession();
		name = data?.user.name ?? null;
		loading = false;
	});
</script>

<AuthCard error={step.error}>
	<h1 class="text-xl">Sign in to connect an agent</h1>
	<p>An app such as Claude asked to use Maia City on your behalf.</p>
	{#if loading}
		<p>Loading…</p>
	{:else if name}
		<Button variant="primary" onclick={() => step.run(continueAs)} disabled={busy}>
			Continue as {name}
		</Button>
		<p>
			Not you?
			<button type="button" class="link" onclick={signIn} disabled={busy}>
				Use another passkey
			</button>
		</p>
	{:else}
		<Button variant="primary" onclick={signIn} disabled={busy}>Sign in with passkey</Button>
	{/if}
</AuthCard>
