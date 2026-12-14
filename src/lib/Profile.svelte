<script lang="ts">
	// I-236: your own profile page, at /profile/ and in the account menu. Everything here is Better
	// Auth on the account system (live), which every environment's browser already talks to: no op
	// of ours in between. Typing happens only in RenameField and EmailLevel (G-5).
	// I-314: each part loads on its own (loadProfile); a part Better Auth guards with a fresh session
	// (the session list, deleting) asks "Confirm it's you" in place instead of failing the page.
	// I-451: a settings page of one-row settings, the danger zone last.
	import { onMount } from 'svelte';
	import { authClient, confirmWithPasskey, refreshToken, type Role } from './api';
	import EmailLevel from './EmailLevel.svelte';
	import { action } from './data.svelte';
	import { day } from './format';
	import ProfileAgents from './ProfileAgents.svelte';
	import ProfileKeys from './ProfileKeys.svelte';
	import ProfileSessions from './ProfileSessions.svelte';
	import {
		deviceRows,
		iso,
		loadAgents,
		loadProfile,
		needsStepUp,
		reloadDevices,
		STEP_UP_TEXT,
		type Account,
		type Agent,
		type Key,
		type Part,
		type Result,
		type Session
	} from './profile-load';
	import RenameField from './RenameField.svelte';

	let { role, onChanged, onSignOut }: { role: Role; onChanged: () => void; onSignOut: () => void } =
		$props();

	let account = $state<Account | null>(null);
	let keys = $state<Part<Key[]>>({ ok: true, data: [] });
	let sessions = $state<Part<number>>({ ok: true, data: 0 });
	let devices = $state<Session[]>([]);
	let current = $state<string | null>(null);
	let agents = $state<Part<Agent[]> | null>(null);
	let loading = $state(true);
	let loadError = $state<string | null>(null);
	// I-329: every change on the page is one action (data.svelte.ts), one at a time: busy while it
	// runs, its failure shown.
	const change = action((step: () => Promise<unknown>) => step());
	const busy = $derived(change.busy);
	const error = $derived(change.error ?? loadError);
	let editing = $state(false);
	let addingEmail = $state(false);
	let confirmDelete = $state(false);
	let deleteStepUp = $state(false);

	/** A placeholder address (a passkey-only account) is no email at all. */
	const realEmail = (a: Account) => (/@passkey\.invalid$/.test(a.email) ? null : a.email);
	const initial = $derived((account?.name.trim()[0] ?? '?').toUpperCase());

	async function must<T>(call: Promise<Result<T>>): Promise<T> {
		const res = await call;
		if (res.error) throw new Error(res.error.message ?? 'That did not work. Try again.');
		return res.data as T;
	}

	const calls = {
		getSession: () => authClient.getSession(),
		listUserPasskeys: () => authClient.passkey.listUserPasskeys(),
		listSessions: () => authClient.listSessions()
	};

	async function load() {
		loading = true;
		loadError = null;
		const p = await loadProfile(calls);
		loading = false;
		if (p.accountError) {
			loadError = p.accountError;
			return;
		}
		if (!p.account) return onSignOut();
		account = p.account;
		({ keys, sessions, devices, current } = p);
	}

	/** The one step-up: a passkey sign-in renews the session, then only the asking part retries. */
	const confirmThen = (retry: () => Promise<unknown>) =>
		change.run(async () => {
			if (!account) return;
			await confirmWithPasskey(account.id);
			await retry();
		});

	const reloadSessions = async () => {
		({ sessions, devices, current } = await reloadDevices(calls));
	};
	const confirmSessions = () => confirmThen(reloadSessions);

	/** One action at a time; its failure is shown, the page reloads what it shows after. */
	const act = (step: () => Promise<unknown>) =>
		change.run(async () => {
			await step();
			await load();
		});

	async function rename(name: string) {
		await must(authClient.updateUser({ name }));
		editing = false;
		// The next token carries the new name, so the account menu shows it too.
		refreshToken();
		onChanged();
		await load();
	}

	async function renameKey(id: string, name: string) {
		await must(authClient.passkey.updatePasskey({ id, name }));
		await load();
	}

	const addKey = () =>
		act(() => must(authClient.passkey.addPasskey({ name: account?.name ?? undefined })));
	const removeKey = (id: string) => act(() => must(authClient.passkey.deletePasskey({ id })));

	/** Signs one other device out. A session that is not fresh asks for the passkey in place. */
	const signOutDevice = (token: string) =>
		change.run(async () => {
			const res = await authClient.revokeSession({ token });
			if (needsStepUp(res.error))
				sessions = { ok: false, stepUp: true, error: STEP_UP_TEXT.sessions };
			else {
				await must(Promise.resolve(res));
				await reloadSessions();
			}
		});

	const reloadAgents = async () => {
		agents = await loadAgents(() => authClient.$fetch<Agent[]>('/agents/list', { method: 'GET' }));
	};
	const disconnect = (client: string) =>
		change.run(async () => {
			await must(authClient.$fetch('/agents/disconnect', { method: 'POST', body: { client } }));
			await reloadAgents();
		});

	const signOutEverywhere = () =>
		change.run(async () => {
			await must(authClient.revokeSessions());
			onSignOut();
		});

	async function remove() {
		deleteStepUp = false;
		const res = await authClient.deleteUser({});
		if (!res.error) return onSignOut();
		// Better Auth deletes only with a fresh session: ask for the passkey, then delete.
		if (needsStepUp(res.error)) deleteStepUp = true;
		else throw new Error(res.error.message ?? 'That did not work. Try again.');
	}
	const deleteAccount = () => change.run(remove);

	onMount(() => {
		load();
		reloadAgents();
	});
</script>

{#snippet heading(id: string, title: string, line: string)}
	<div class="about">
		<h2 class="text-lg" id={`profile-${id}`}>{title}</h2>
		<p class="hint text-sm">{line}</p>
	</div>
{/snippet}

<div class="profile" aria-busy={loading}>
	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}
	{#if loading && !account}
		<p role="status">Loading your account…</p>
	{:else if account}
		<header class="who card">
			<span class="hex text-xl" aria-hidden="true">{initial}</span>
			<div class="what">
				<strong class="text-xl">{account.name}</strong>
				<span class="hint">{realEmail(account) ?? 'No email yet'}</span>
				<span class="hint text-sm">
					<span class="role">{role}</span>
					{#if account.createdAt}
						· Member since {day(iso(account.createdAt))}
					{/if}
				</span>
			</div>
		</header>

		<section aria-labelledby="profile-account">
			{@render heading('account', 'Account', 'Your name, and the address we reach you at.')}
			<ul class="rows card">
				<li>
					{#if editing}
						<RenameField
							id="profile-rename"
							label="Your name"
							value={account.name}
							onSave={rename}
							onCancel={() => (editing = false)}
						/>
					{:else}
						<span class="what">
							<span class="hint text-sm">Name</span>
							<strong>{account.name}</strong>
						</span>
						<button
							type="button"
							aria-label="Change name"
							onclick={() => (editing = true)}
							disabled={busy}
						>
							Change
						</button>
					{/if}
				</li>
				<li>
					<span class="what">
						<span class="hint text-sm">Email</span>
						{#if realEmail(account)}
							<strong>{realEmail(account)}</strong>
							<span class="hint text-xs"
								>{account.emailVerified ? 'verified' : 'not verified'}</span
							>
						{:else}
							<span class="hint text-sm">
								No email yet. Your passkey is your key; an email lets us reach you.
							</span>
						{/if}
					</span>
					{#if addingEmail}
						<button type="button" onclick={() => (addingEmail = false)}>Cancel</button>
					{:else}
						<button
							type="button"
							aria-label={realEmail(account) ? 'Change email' : 'Add email'}
							onclick={() => (addingEmail = true)}
							disabled={busy}
						>
							{realEmail(account) ? 'Change' : 'Add'}
						</button>
					{/if}
				</li>
				{#if addingEmail}
					<li>
						<EmailLevel
							onVerified={() => {
								addingEmail = false;
								onChanged();
								load();
							}}
						/>
					</li>
				{/if}
			</ul>
		</section>

		<section aria-labelledby="profile-keys">
			{@render heading('keys', 'Passkeys', 'What signs you in. No password exists.')}
			<ProfileKeys {keys} {busy} onRename={renameKey} onAdd={addKey} onRemove={removeKey} />
		</section>

		<section aria-labelledby="profile-sessions">
			{@render heading(
				'sessions',
				'Sessions',
				'Every browser you are signed in on, and the environment it signed in to. Agents hold their own tokens.'
			)}
			<ProfileSessions
				{sessions}
				devices={deviceRows(devices, current)}
				{busy}
				onSignOut={signOutDevice}
				onSignOutEverywhere={signOutEverywhere}
			>
				{#snippet stepUp()}
					<button type="button" class="primary" onclick={confirmSessions} disabled={busy}>
						Confirm it's you
					</button>
				{/snippet}
			</ProfileSessions>
		</section>

		<section aria-labelledby="profile-agents">
			{@render heading(
				'agents',
				'Connected agents',
				'Apps you approved to act as you. A disconnected one stops on live at once, elsewhere within the hour, until you approve it again.'
			)}
			<ProfileAgents {agents} {busy} onDisconnect={disconnect} />
		</section>

		<section class="danger" aria-labelledby="profile-danger">
			{@render heading('danger', 'Danger zone', 'What cannot be undone.')}
			<ul class="rows card">
				<li>
					<span class="what">
						<strong>Delete account</strong>
						<span class="hint text-sm">
							This deletes your account, its passkeys and its sessions on Maia City for good.
						</span>
					</span>
					{#if confirmDelete}
						{#if deleteStepUp}
							<p class="hint text-sm">{STEP_UP_TEXT.delete}</p>
							<button
								type="button"
								class="primary"
								onclick={() => confirmThen(remove)}
								disabled={busy}
							>
								Confirm it's you
							</button>
						{/if}
						<span class="actions">
							<button type="button" class="delete" onclick={deleteAccount} disabled={busy}>
								Delete my account
							</button>
							<button type="button" onclick={() => (confirmDelete = false)} disabled={busy}>
								Keep it
							</button>
						</span>
					{:else}
						<button
							type="button"
							class="delete"
							onclick={() => (confirmDelete = true)}
							disabled={busy}
						>
							Delete account
						</button>
					{/if}
				</li>
			</ul>
		</section>
	{/if}
</div>

<style>
	.profile {
		display: grid;
		gap: 2rem;
		max-width: 60rem;
		margin: 0 auto;
		/* Nothing ends under the nav pill. */
		padding: 0 1rem var(--bar-room);
	}
	.profile :global(:is(p, h2)) {
		margin: 0;
	}
	.profile :global(.hint) {
		color: var(--muted);
	}
	.profile :global(.what) {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	/* The one look of a settings row, in every section. */
	.profile :global(.rows) {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.profile :global(.rows > li) {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.6rem 1rem;
		padding: 0.85rem 1.1rem;
	}
	.profile :global(.rows > li + li) {
		border-top: 1px solid var(--line);
	}
	.profile :global(.actions) {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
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
	section {
		display: grid;
		gap: 0.6rem;
	}
	.danger h2,
	.delete {
		color: var(--red);
		border-color: var(--red);
	}
	.danger .rows {
		outline: 1px solid var(--red);
	}
	/* On a wide screen a section's purpose stands beside its rows. */
	@media (min-width: 1100px) {
		section {
			grid-template-columns: 15rem minmax(0, 1fr);
			gap: 2rem;
		}
	}
</style>
