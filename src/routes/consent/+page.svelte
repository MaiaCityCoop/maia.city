<script lang="ts">
	import Button from '#lib/brand/Button.svelte';
	import { onMount } from 'svelte';
	import { authClient } from '#lib/api.ts';
	import AuthCard from '#lib/AuthCard.svelte';
	import { action } from '#lib/data.svelte.ts';
	import { clientName, decide, isOAuthRequest } from '#lib/oauth.ts';

	let app = $state('An app');
	let you = $state<string | null>(null);

	// On success the page leaves for the agent, so busy stays until then (I-329: an action).
	let leaving = $state(false);
	const answer = action(async (accept: boolean) => {
		await decide(accept);
		leaving = true;
	});
	const busy = $derived(answer.busy || leaving);

	onMount(async () => {
		if (!isOAuthRequest()) {
			location.href = '../';
			return;
		}
		const params = new URLSearchParams(location.search);
		const [{ data }, appName] = await Promise.all([
			authClient.getSession(),
			clientName(params.get('client_id') ?? '')
		]);
		you = data?.user.name ?? null;
		app = appName;
	});
</script>

<AuthCard error={answer.error}>
	<h1 class="text-xl">{app} wants to act as {you ?? 'you'}</h1>
	<p>
		It will use the Maia City MCP with your role in each environment. MCP is only open to admins.
		You can disconnect it at any time on your profile page.
	</p>
	<div class="actions">
		<Button variant="primary" onclick={() => answer.run(true)} disabled={busy}>Allow</Button>
		<Button onclick={() => answer.run(false)} disabled={busy}>Deny</Button>
	</div>
</AuthCard>
