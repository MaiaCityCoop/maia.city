<script lang="ts">
	import Card from './brand/Card.svelte';
	// Who you are, on top of the profile page (I-451). Profile.svelte owns the calls and the rows' look.
	import type { Role } from './api';
	import { day } from './format';
	import { iso, type Account } from './profile-load';

	let { account, role, email }: { account: Account; role: Role; email: string | null } = $props();

	const initial = $derived((account.name.trim()[0] ?? '?').toUpperCase());
</script>

<Card as="header"
	><div class="who">
		<span class="initial control text-xl" aria-hidden="true">{initial}</span>
		<div class="what">
			<strong class="text-xl">{account.name}</strong>
			<span class="hint">{email ?? 'No email yet'}</span>
			<span class="hint text-sm">
				<span class="role">{role}</span>
				{#if account.createdAt}
					· Member since {day(iso(account.createdAt))}
				{/if}
			</span>
		</div>
	</div></Card
>

<style>
	.who {
		display: flex;
		align-items: center;
		gap: 1.1rem;
	}
	/* The nav pill's hexagon, larger. */
	.initial {
		display: grid;
		place-items: center;
		flex: none;
		width: 4rem;
		height: 4rem;
		font-family: var(--heading);
		font-weight: 600;
	}
	.role {
		text-transform: capitalize;
	}
</style>
