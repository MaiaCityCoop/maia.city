<script lang="ts">
	import Card from './brand/Card.svelte';
	import Button from './brand/Button.svelte';
	// I-451: one row per signed-in device on the profile page, this one first. Profile.svelte owns the
	// calls and the rows' look.
	import type { Snippet } from 'svelte';
	import { ago, day, plural } from './format';
	import type { Device, Part } from './profile-load';

	let {
		sessions,
		devices,
		busy,
		onSignOut,
		onSignOutEverywhere,
		stepUp
	}: {
		sessions: Part<number>;
		devices: Device[];
		busy: boolean;
		onSignOut: (token: string) => void;
		onSignOutEverywhere: () => void;
		/** Asks for the passkey when the list needs a fresh session. */
		stepUp: Snippet;
	} = $props();
</script>

<Card as="div"
	><ul class="rows list dotted">
		{#each devices as d (d.id)}
			<li>
				<span class="what">
					<strong>{d.name}</strong>
					<span class="hint text-sm">
						{[
							d.current && 'This device',
							d.env,
							d.signedIn && `signed in ${day(d.signedIn)}`,
							d.active && `active ${ago(d.active)} ago`
						]
							.filter(Boolean)
							.join(' · ')}
					</span>
				</span>
				{#if !d.current}
					<Button
						small
						aria-label={`Sign out ${d.name}`}
						onclick={() => onSignOut(d.token)}
						disabled={busy}
					>
						Sign out
					</Button>
				{/if}
			</li>
		{/each}
		{#if !sessions.ok}
			<li>
				{#if sessions.stepUp}
					<span class="hint text-sm">{sessions.error}</span>
					{@render stepUp()}
				{:else}
					<p class="error" role="alert">{sessions.error}</p>
				{/if}
			</li>
		{/if}
		<li>
			{#if sessions.ok}
				<span class="hint text-sm">
					Signed in on {plural(sessions.data, 'device')}, this one included.
				</span>
			{/if}
			<Button small onclick={onSignOutEverywhere} disabled={busy}>Sign out everywhere</Button>
		</li>
	</ul></Card
>
