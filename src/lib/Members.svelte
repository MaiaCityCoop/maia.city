<script lang="ts">
	// I-165: the admin Members page. Its two controls, the Invite button and the role select, are
	// Samuel's explicit exception to the agent-driven UI (G-5); both only call ops.
	import { action, op, query } from './data.svelte';
	import type { Me, Role } from './api';
	import { startAuthentication } from '@simplewebauthn/browser';

	let { me }: { me: Me } = $props();

	type Stage = 'traveler' | 'verified' | 'invited' | 'citizen' | 'villager';
	type Member = {
		id: string;
		name: string;
		email: string | null;
		live_role: Role;
		override: Role | null;
		role: Role;
		last_seen: string | null;
		stage: Stage;
		invite_expires_at: string | null;
		citizen: boolean;
		/** I-159: paying without having finished the onboarding, which is not citizenship. */
		paid_incomplete: boolean;
		/** I-177: the server says whether you may invite them now, and why not. */
		invite: 'ready' | 'no_email' | null;
	};
	type List = {
		env: string;
		isAccountSystem: boolean;
		/** I-465: roles are changed here (live, or a localhost run); elsewhere they come from live. */
		roles_here: boolean;
		members: Member[];
	};
	// I-329: the list is a query and each change an action (data.svelte.ts); the list reloads
	// after every change, failed or not.
	const list = query(() => op<List>('members.list'));
	const data = $derived(list.value ?? null);
	const change = action(async (run: () => Promise<unknown>) => {
		try {
			await run();
		} finally {
			await list.reload();
		}
	});
	const error = $derived(change.error ?? list.error);
	let busy = $state<string | null>(null);

	const adminCount = $derived(data?.members.filter((m) => m.role === 'admin').length ?? 0);

	async function act(id: string, run: () => Promise<unknown>) {
		busy = id;
		await change.run(run);
		busy = null;
	}

	/** I-305: on live a role change is signed with your passkey, bound to this id and role. */
	async function signedRole(id: string, role: string | null) {
		if (!data?.isAccountSystem) return op('members.set_role', { id, role });
		const options = await op<Parameters<typeof startAuthentication>[0]['optionsJSON']>(
			'members.role_challenge',
			{ id, role }
		);
		const response = await startAuthentication({ optionsJSON: options });
		return op('members.set_role', { id, role, response });
	}
	const setRole = (id: string, value: string) =>
		act(id, () => signedRole(id, value === 'inherit' ? null : value));
	const invite = (id: string) => act(id, () => op('onboarding.invite', { user: id }));

	/** The stage as the onboarding names it, an open invite with the time it has left. */
	function level(m: Member) {
		if (m.stage === 'invited' && m.invite_expires_at) {
			const h = Math.max(0, Math.round((Date.parse(m.invite_expires_at) - Date.now()) / 3.6e6));
			return `invited, ${h} h left`;
		}
		return {
			traveler: 'traveler',
			verified: 'email',
			invited: 'invited',
			citizen: 'citizen',
			villager: 'village'
		}[m.stage];
	}

	/** Why the role select is off, or null when it may change. */
	function locked(m: Member) {
		if (m.id === me.id) return 'Your own role is changed by another admin.';
		if (m.role === 'admin' && adminCount <= 1)
			return 'The last admin: make someone else admin first.';
		return null;
	}
</script>

{#if data}
	<p class="hint">
		{#if data.isAccountSystem}
			Every account, with its <strong>live</strong> role, which holds in every environment.
		{:else if !data.roles_here}
			Roles come from live. Change them on your Members page at maia.city.
		{:else}
			Roles in <strong>{data.env}</strong> only. "inherit" uses the account's live role.
		{/if}
	</p>
	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}
	<!-- I-177: one row per person that wraps on a phone, not a five-column table. -->
	<ul class="members">
		{#each data.members as m (m.id)}
			{@const why = locked(m)}
			<li class="member">
				<div class="who">
					<strong class="name">{m.name}</strong>
					{#if m.id === me.id}
						<span class="tag text-xs radius-pill">you</span>
					{/if}
					{#if m.paid_incomplete}
						<span class="tag warn text-xs radius-pill"> paid, onboarding incomplete </span>
					{/if}
				</div>
				<dl class="facts">
					<div>
						<dt>Level</dt>
						<dd>{level(m)}</dd>
					</div>
					<div>
						<dt>Live role</dt>
						<dd>{m.live_role}</dd>
					</div>
				</dl>
				<div class="controls">
					{#if data.roles_here}
						<label class="role">
							<span>{data.isAccountSystem ? 'Role' : 'Role here'}</span>
							<select
								class="radius-xs"
								aria-label="Role for {m.name}"
								disabled={!!why || busy === m.id}
								value={data.isAccountSystem ? m.live_role : (m.override ?? 'inherit')}
								onchange={(e) => setRole(m.id, e.currentTarget.value)}
							>
								{#if !data.isAccountSystem}
									<option value="inherit">inherit ({m.live_role})</option>
								{/if}
								<option value="admin">admin</option>
								<option value="traveler">traveler</option>
							</select>
						</label>
					{/if}
					{#if m.invite === 'ready'}
						<button
							type="button"
							class="invite radius-xs"
							disabled={busy === m.id}
							title="Invite {m.id === me.id ? 'yourself' : m.name} to level 3 (24 hours)"
							onclick={() => invite(m.id)}
						>
							Invite
						</button>
					{/if}
				</div>
				{#if data.roles_here && why && m.id !== me.id}
					<p class="note text-sm">{why}</p>
				{/if}
				{#if m.invite === 'no_email'}
					<p class="note text-sm">Can be invited once they add and verify an email.</p>
				{/if}
			</li>
		{/each}
	</ul>
{:else if error}
	<p class="error" role="alert">{error}</p>
{:else}
	<p class="empty" role="status">Loading…</p>
{/if}

<style>
	.tag {
		color: var(--muted);
		border: 1px solid var(--line);
		padding: 0.05rem 0.5rem;
	}
	.tag.warn {
		color: var(--red);
	}
	.hint,
	.note {
		color: var(--muted);
	}
	.note {
		margin: 0.4rem 0 0;
	}
	.members {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.member {
		padding: 0.85rem 0;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
		margin: 0.35rem 0 0.6rem;
	}
	.facts div {
		display: flex;
		gap: 0.35rem;
	}
	.facts dt {
		color: var(--muted);
	}
	.facts dd {
		margin: 0;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
	}
	.role {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		color: var(--muted);
	}
	select,
	button {
		background: var(--card-2);
		color: inherit;
		border: 1px solid var(--line);
		padding: 0.4rem 0.6rem;
		max-width: 100%;
	}
	.invite {
		white-space: nowrap;
	}
</style>
