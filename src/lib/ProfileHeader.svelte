<script lang="ts">
	// Who you are, on top of the profile page (I-451). Profile.svelte owns the calls and the rows' look.
	import type { Role } from './api';
	import { day } from './format';
	import { iso, type Account } from './profile-load';

	let { account, role, email }: { account: Account; role: Role; email: string | null } = $props();

	const initial = $derived((account.name.trim()[0] ?? '?').toUpperCase());
</script>

<header class="who card">
	<span class="hex text-xl" aria-hidden="true">{initial}</span>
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
</header>

<style>
	.who {
		display: flex;
		align-items: center;
		gap: 1.1rem;
		padding: 1.2rem 1.4rem;
	}
	/* The nav pill's hexagon, larger. */
	.hex {
		display: grid;
		place-items: center;
		flex: none;
		width: 4rem;
		height: 3.6rem;
		background: var(--amber);
		color: var(--navy);
		font-weight: 700;
		clip-path: polygon(25% 5%, 75% 5%, 100% 50%, 75% 95%, 25% 95%, 0% 50%);
	}
	.role {
		text-transform: capitalize;
	}
</style>
