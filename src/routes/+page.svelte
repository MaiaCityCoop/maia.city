<script lang="ts">
	import { action } from '#lib/data.svelte.ts';
	import { onMount } from 'svelte';
	import { updated } from '$app/state';
	import { authClient, clearSession, completeHandoff, redeemHandoff, type Me } from '#lib/api.ts';
	import Auth from '#lib/Auth.svelte';
	import { boot, forget, rememberedMe } from '#lib/session.ts';
	import Dashboard from '#lib/Dashboard.svelte';
	import GateLibrary from '#lib/GateLibrary.svelte';
	import GateView from '#lib/GateView.svelte';
	import IntentDetail from '#lib/IntentDetail.svelte';
	import Landing from '#lib/Landing.svelte';
	import MaiaChat from '#lib/MaiaChat.svelte';
	import NavPill from '#lib/NavPill.svelte';
	import Shell from '#lib/shell/Shell.svelte';
	import { routeTitle } from '#lib/apps.ts';
	import Members from '#lib/Members.svelte';
	import ArtifactLibrary from '#lib/ArtifactLibrary.svelte';
	import ArtifactView from '#lib/ArtifactView.svelte';
	import { readRoute, type Route, type View } from '#lib/views.ts';
	import Waitlist from '#lib/Waitlist.svelte';
	import { setReloadBusy, shouldReload } from '#lib/release.ts';
	import LazyView from '#lib/LazyView.svelte';

	let me = $state<Me | null>(null);
	let loading = $state(true);
	let route = $state<Route>(readRoute());

	function go(next: Partial<Route>) {
		route = {
			v: 'home',
			i: null,
			r: null,
			g: null,
			s: null,
			k: null,
			m: null,
			c: null,
			p: null,
			...next
		};
		const url = new URL(location.href);
		for (const k of ['v', 'i', 'r', 'g', 's', 'k', 'm', 'c', 'p']) url.searchParams.delete(k);
		if (route.v !== 'home') url.searchParams.set('v', route.v);
		for (const k of ['i', 'r', 'g', 'k', 'm', 'c', 'p'] as const)
			if (route[k]) url.searchParams.set(k, route[k]);
		if (route.s) url.searchParams.set('s', route.s);
		// I-72: a new release is out, so this navigation loads it instead of staying on old code.
		if (shouldReload({ updated: updated.current, hidden: false, navigating: true, busy: chatOpen }))
			return location.assign(url);
		history.pushState(null, '', url);
		scrollTo(0, 0);
	}
	const isAdmin = $derived(me?.role === 'admin');
	const view = $derived<View>(route.v);
	/** I-30: the avenMAIA chat, opened from the nav pill's star. */
	let chatOpen = $state(false);
	// I-474: a view's "Try again" never reloads over an open chat.
	setReloadBusy(() => chatOpen);
	/** I-72: a tab in the background switches to a new release while nobody looks. */
	function reloadIfAway() {
		if (
			shouldReload({
				updated: updated.current,
				hidden: document.hidden,
				navigating: false,
				busy: chatOpen
			})
		)
			location.reload();
	}
	$effect(reloadIfAway);
	/** Visitors: joining the waitlist and signing in open over the landing page. */
	let dialog = $state<HTMLDialogElement>();
	let authMode = $state<'join' | 'signin'>('join');
	/** Set on the live site when localhost asked to borrow a session. */
	const handoffTo = new URLSearchParams(location.search).get('handoff');

	/** One boot call (I-18); a remembered profile paints the page before it answers. */
	async function loadMe() {
		try {
			me = await boot();
		} catch (e) {
			// Signed out (401/403): forget everything. Unreachable: keep the remembered page.
			if (/→ 40[13]$/.test(e instanceof Error ? e.message : '')) {
				me = null;
				await forget();
			} else if (!me) me = null;
		} finally {
			loading = false;
		}
	}

	function openAccount(mode: 'join' | 'signin') {
		authMode = mode;
		dialog?.showModal();
	}

	async function signedIn() {
		dialog?.close();
		await loadMe();
	}

	async function signOut() {
		// signing out goes on locally even when the server cannot be reached
		await authClient.signOut().catch(() => {});
		await forget();
		clearSession();
		location.reload();
	}

	// I-329: going on to the other environment is an action (data.svelte.ts); its error is kept.
	const handoff = action(() => completeHandoff(handoffTo!));
	const continueHandoff = () => handoff.run();

	onMount(async () => {
		const remembered = handoffTo ? null : rememberedMe();
		if (remembered) {
			me = remembered;
			loading = false;
		}
		await redeemHandoff();
		await loadMe();
	});
</script>

<svelte:window onpopstate={() => (route = readRoute())} />
<svelte:document onvisibilitychange={reloadIfAway} />

{#if !me && !handoffTo}
	<Landing onJoin={() => openAccount('join')} onSignIn={() => openAccount('signin')} />
	<dialog
		bind:this={dialog}
		class="account radius-lg"
		aria-label={authMode === 'join' ? 'Join the waitlist' : 'Sign in'}
		onclick={(e) => e.target === dialog && dialog?.close()}
		onkeydown={(e) => e.key === 'Escape' && dialog?.close()}
	>
		<button type="button" class="close text-lg" aria-label="Close" onclick={() => dialog?.close()}>
			&#215;
		</button>
		<Auth onSignedIn={signedIn} mode={authMode} />
	</dialog>
{:else}
	<main class:fit={me && isAdmin && !handoffTo && view === 'intents' && !route.i}>
		<Shell title={routeTitle(view)} {center}>
			{#if handoff.error}
				<p class="error" role="alert">{handoff.error}</p>
			{/if}

			{#if loading}
				<p>Loading…</p>
			{:else if me && handoffTo}
				<section class="handoff card">
					<p>Sign <strong>{handoffTo}</strong> in as <strong>{me.name}</strong>?</p>
					<button type="button" onclick={continueHandoff}>Continue to {handoffTo}</button>
				</section>
			{:else if me && view === 'journey'}
				<!-- I-146: the onboarding, for everyone signed in; its own chunk. -->
				<LazyView load={() => import('#lib/Journey.svelte')}>
					{#snippet children(Journey)}
						<Journey onGame={() => go({ v: 'game' })} />
					{/snippet}
				</LazyView>
			{:else if me && view === 'profile'}
				<!-- I-236: your own account, for everyone signed in; its own chunk. -->
				{@const role = me.role}
				<LazyView load={() => import('#lib/Profile.svelte')}>
					{#snippet children(Profile)}
						<Profile {role} onChanged={loadMe} onSignOut={signOut} />
					{/snippet}
				</LazyView>
			{:else if me && !isAdmin}
				<!-- I-135: travelers see their membership here; I-159: the way to citizenship is the journey. -->
				{#if view === 'membership'}
					<LazyView load={() => import('#lib/Membership.svelte')}>
						{#snippet children(Membership)}
							<Membership onGame={() => go({ v: 'game' })} onJourney={() => go({ v: 'journey' })} />
						{/snippet}
					</LazyView>
				{:else if view === 'game'}
					<!-- I-159: "Become a citizen" leads to the journey, never straight to the checkout. -->
					<LazyView load={() => import('#lib/GameScreen.svelte')}>
						{#snippet children(GameScreen)}
							<GameScreen onMembership={() => go({ v: 'journey' })} />
						{/snippet}
					</LazyView>
				{:else}
					<!-- I-159: a signed-in person lands on the journey at their level. -->
					<Waitlist>
						<LazyView load={() => import('#lib/Journey.svelte')}>
							{#snippet children(Journey)}
								<Journey onGame={() => go({ v: 'game' })} />
							{/snippet}
						</LazyView>
					</Waitlist>
				{/if}
			{:else if me}
				{#if view === 'members'}
					<Members {me} />
				{:else if view === 'identities'}
					<!-- I-189: every author, with its accounts; its own chunk, fetched when opened. -->
					{#key route.p}
						<LazyView load={() => import('#lib/Identities.svelte')}>
							{#snippet children(Identities)}
								<Identities
									identity={route.p}
									onOpen={(p) => go({ v: 'identities', p })}
									onClose={() => go({ v: 'identities' })}
									onArtifact={(r) => go({ v: 'artifacts', r })}
								/>
							{/snippet}
						</LazyView>
					{/key}
				{:else if view === 'home'}
					<Dashboard role={me.role} onGo={(v) => go({ v })} />
				{:else if view === 'brain'}
					<!-- I-145: the Brain notebook is its own chunk, fetched when opened. -->
					<LazyView load={() => import('#lib/BrainView.svelte')}>
						{#snippet children(BrainView)}
							<BrainView
								kind={route.k ?? 'memories'}
								memory={route.m}
								onKind={(k) => go({ v: 'brain', k })}
								onMemory={(m) => go({ v: 'brain', k: route.k, m })}
							/>
						{/snippet}
					</LazyView>
				{:else if view === 'membership'}
					<!-- I-159: admins go through the same onboarding as everyone. -->
					<LazyView load={() => import('#lib/Membership.svelte')}>
						{#snippet children(Membership)}
							<Membership onGame={() => go({ v: 'game' })} onJourney={() => go({ v: 'journey' })} />
						{/snippet}
					</LazyView>
				{:else if view === 'game'}
					<LazyView load={() => import('#lib/GameScreen.svelte')}>
						{#snippet children(GameScreen)}
							<GameScreen onMembership={() => go({ v: 'journey' })} />
						{/snippet}
					</LazyView>
				{:else if view === 'flows'}
					<!-- I-263: every flow, admins only; its own chunk, fetched when opened. -->
					<LazyView load={() => import('#lib/Flows.svelte')}>
						{#snippet children(Flows)}
							<Flows />
						{/snippet}
					</LazyView>
				{:else if view === 'inbox'}
					<!-- I-148: every mail, admins only; its own chunk, fetched when opened. -->
					<LazyView load={() => import('#lib/Inbox.svelte')}>
						{#snippet children(Inbox)}
							<Inbox mail={route.m} onMail={(m) => go({ v: 'inbox', m })} />
						{/snippet}
					</LazyView>
				{:else if view === 'stories'}
					<!-- I-127: the Stories view is its own chunk, fetched when opened. -->
					<LazyView load={() => import('#lib/StoriesView.svelte')}>
						{#snippet children(StoriesView)}
							<StoriesView story={route.c} onStory={(c) => go({ v: 'stories', c })} />
						{/snippet}
					</LazyView>
				{:else if view === 'gates' && route.g}
					{#key route.g}
						<GateView
							name={route.g}
							onClose={() => go({ v: 'gates' })}
							onIntent={(i) => go({ v: 'intents', i })}
						/>
					{/key}
				{:else if view === 'gates'}
					<GateLibrary
						skill={route.s}
						onSkill={(s) => go({ v: 'gates', s })}
						onOpen={(g) => go({ v: 'gates', g })}
					/>
				{:else if view === 'artifacts' && route.r}
					{#key route.r}
						<ArtifactView
							id={route.r}
							onClose={() => go({ v: 'artifacts' })}
							onIntent={(i) => go({ v: 'intents', i })}
							onIdentity={(p) => go({ v: 'identities', p })}
						/>
					{/key}
				{:else if view === 'artifacts'}
					<ArtifactLibrary onOpen={(r) => go({ v: 'artifacts', r })} />
				{:else if route.i}
					{#key route.i}
						<IntentDetail
							name={route.i}
							onClose={() => go({ v: 'intents' })}
							onGate={(g) => go({ v: 'gates', g })}
							onIntent={(i) => go({ v: 'intents', i })}
						/>
					{/key}
				{:else}
					<LazyView load={() => import('#lib/IntentBoard.svelte')}>
						{#snippet children(IntentBoard)}
							<IntentBoard onOpen={(i) => go({ v: 'intents', i })} />
						{/snippet}
					</LazyView>
				{/if}
			{:else}
				<!-- Our sign-in is drawn for the navy brand, so it keeps a navy card on the paper app. -->
				<div class="account-card radius-lg"><Auth onSignedIn={loadMe} /></div>
			{/if}
		</Shell>
		{#if isAdmin && chatOpen}
			<MaiaChat
				onClose={() => (chatOpen = false)}
				onIntent={(i) => {
					chatOpen = false;
					go({ v: 'intents', i });
				}}
			/>
		{/if}
	</main>
{/if}

<!-- I-196: the bottom bar's centre: signed in, the nav pill on every view, so home is one tap away
     and the account is its right wing (I-195, I-71); the star is everyone's, the chat the admins'
     (G-47). Signed out, the landing keeps its own Sign in (Samuel, 2026-12-09). -->
{#snippet center()}
	{#if me && !loading && !handoffTo}
		<NavPill
			{me}
			onHome={() => go({ v: 'home' })}
			onMaia={isAdmin ? () => (chatOpen = !chatOpen) : undefined}
			onSignOut={signOut}
		/>
	{/if}
{/snippet}

<style>
	.account {
		width: min(560px, calc(100vw - 24px));
		box-sizing: border-box;
		padding: 40px 40px 36px;
		border: 1px solid color-mix(in srgb, var(--cream) 16%, transparent);
		background:
			radial-gradient(
				120% 80% at 100% 0%,
				color-mix(in srgb, var(--ember) 16%, transparent),
				transparent 60%
			),
			linear-gradient(180deg, var(--night-2), var(--night));
		color: var(--cream);
		box-shadow: 0 30px 80px color-mix(in srgb, var(--shade) 55%, transparent);
	}
	.account[open] {
		animation: rise 0.22s ease-out;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(12px) scale(0.98);
		}
	}
	.account-card {
		max-width: 560px;
		margin: 3rem auto;
		padding: 40px;
		background: linear-gradient(180deg, var(--night-2), var(--night));
	}
	.account::backdrop {
		background: color-mix(in srgb, var(--shade) 62%, transparent);
		backdrop-filter: blur(6px);
	}
	.close {
		position: absolute;
		top: 16px;
		right: 16px;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 1.5px solid color-mix(in srgb, var(--cream) 22%, transparent);
		background: none;
		color: var(--cream);
		line-height: 1;
	}
	.close:hover {
		border-color: var(--cream);
	}
	@media (max-width: 560px) {
		.account {
			padding: 32px 22px 26px;
		}
	}
	main {
		max-width: 1400px;
		margin: 0 auto;
		padding: 1rem 1.25rem 7rem;
	}
	/* I-48: on the board the page does not scroll; main fills the space left and the columns scroll. */
	main.fit {
		min-height: 0;
		/* I-57: the columns run to the bottom; each column keeps the nav pill's room itself. */
		padding-bottom: 0.75rem;
		display: flex;
		flex-direction: column;
	}
	/* I-293: on a phone the board's own bottom padding (its columns' shadow room) is the whole gap. */
	@media (max-width: 760px) {
		main.fit {
			padding-bottom: 0;
		}
	}
	.handoff {
		padding: 1.4rem;
	}
</style>
