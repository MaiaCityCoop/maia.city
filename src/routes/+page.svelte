<script lang="ts">
	import Button from '#lib/brand/Button.svelte';
	import Card from '#lib/brand/Card.svelte';
	import { action } from '#lib/data.svelte.ts';
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { updated } from '$app/state';
	import { authClient, clearSession, completeHandoff, redeemHandoff, type Me } from '#lib/api.ts';
	import Auth from '#lib/Auth.svelte';
	import { arrive } from '#lib/arrive.ts';
	import { boot, forget, rememberedMe, whoIs } from '#lib/session.ts';
	import Dashboard from '#lib/Dashboard.svelte';
	import League from '#lib/league/League.svelte';
	import MaiaChat from '#lib/MaiaChat.svelte';
	import NavPill from '#lib/NavPill.svelte';
	import Shell from '#lib/shell/Shell.svelte';
	import { routeTitle } from '#lib/apps.ts';
	import Members from '#lib/Members.svelte';
	import ArtifactLibrary from '#lib/ArtifactLibrary.svelte';
	import ArtifactView from '#lib/ArtifactView.svelte';
	import { isHash } from '#lib/files/files.ts';
	import FileView from '#lib/files/FileView.svelte';
	import { readRoute, type Route, type View } from '#lib/views.ts';
	import { arrivesAtNew, shouldReload } from '#lib/release.ts';

	let me = $state<Me | null>(null);
	let loading = $state(true);
	let route = $state<Route>(readRoute());

	function go(next: Partial<Route>) {
		route = {
			v: 'home',
			r: null,
			m: null,
			c: null,
			p: null,
			...next
		};
		const url = new URL(location.href);
		for (const k of ['v', 'r', 'm', 'c', 'p']) url.searchParams.delete(k);
		if (route.v !== 'home') url.searchParams.set('v', route.v);
		for (const k of ['r', 'm', 'c', 'p'] as const) if (route[k]) url.searchParams.set(k, route[k]);
		// A new release is out, so this navigation loads it instead of staying on old code.
		if (shouldReload({ updated: updated.current, hidden: false, navigating: true, busy: chatOpen }))
			return location.assign(url);
		history.pushState(null, '', url);
		scrollTo(0, 0);
	}
	/** The avenMAIA chat, opened from the nav pill's star. */
	let chatOpen = $state(false);
	const isAdmin = $derived(me?.role === 'admin');
	const view = $derived<View>(route.v);
	/** Set on the live site when localhost asked to borrow a session. */
	const handoffTo = new URLSearchParams(location.search).get('handoff');
	const home = $derived(view === 'home' || view === 'signin');
	/** The league's pictures go from edge to edge. */
	const wide = $derived(
		!!me &&
			!loading &&
			!handoffTo &&
			(view === 'nominate' || view === 'league' || (home && !isAdmin))
	);
	/** Typed words or a talk with Maia would be lost by loading the page anew. */
	const busy = $derived(chatOpen || view === 'nominate');
	/** A tab in the background switches to a new release while nobody looks. */
	function reloadIfAway() {
		if (
			shouldReload({
				updated: updated.current,
				hidden: document.hidden,
				navigating: false,
				busy
			})
		)
			location.reload();
	}
	$effect(reloadIfAway);
	/** Opened, or come back to: a newer release is loaded before anything is begun. */
	async function arrived() {
		if (document.hidden || busy || handoffTo) return;
		if (await arrivesAtNew(() => updated.check(), sessionStorage)) location.reload();
	}

	/** One boot call; a remembered profile paints the page before it answers. */
	async function loadMe() {
		me = await whoIs(me);
		loading = false;
	}

	async function signedIn() {
		me = await arrive(boot);
		loading = false;
		if (view === 'signin') go({});
	}

	async function signOut() {
		// signing out goes on locally even when the server cannot be reached
		await authClient.signOut().catch(() => {});
		await forget();
		clearSession();
		location.reload();
	}

	// Going on to the other environment is an action (data.svelte.ts); its error is kept.
	const handoff = action(() => completeHandoff(handoffTo!));
	const continueHandoff = () => handoff.run();

	// A link on the page changes the address without a new page.
	afterNavigate(() => (route = readRoute()));
	onMount(async () => {
		const remembered = handoffTo ? null : rememberedMe();
		if (remembered) {
			me = remembered;
			loading = false;
		}
		await redeemHandoff();
		void arrived();
		await loadMe();
	});
</script>

<svelte:window onpopstate={() => (route = readRoute())} />
<svelte:document
	onvisibilitychange={() => {
		reloadIfAway();
		void arrived();
	}}
/>

{#if !me && !handoffTo}
	<main class="wide">
		{#if view === 'nominate'}
			{#await import('#lib/league/Nominate.svelte') then { default: Nominate }}
				<Nominate {me} onSignedIn={signedIn} />
			{/await}
		{:else if view === 'signin'}
			{#await import('#lib/league/SignIn.svelte') then { default: SignIn }}
				<SignIn onSignedIn={signedIn} />
			{/await}
		{:else}
			<League />
		{/if}
	</main>
{:else}
	<main class:wide class:pilled={wide}>
		<Shell title={routeTitle(view)} bare={wide || (isAdmin && !handoffTo && home)} {center}>
			{#if handoff.error}
				<p class="error" role="alert">{handoff.error}</p>
			{/if}

			{#if loading}
				<p>Loading…</p>
			{:else if me && handoffTo}
				<Card>
					<p>Sign <strong>{handoffTo}</strong> in as <strong>{me.name}</strong>?</p>
					<Button onclick={continueHandoff}>Continue to {handoffTo}</Button>
				</Card>
			{:else if me && view === 'nominate'}
				{#await import('#lib/league/Nominate.svelte') then { default: Nominate }}
					<Nominate {me} onSignedIn={loadMe} />
				{/await}
			{:else if me && view === 'journey'}
				<!-- The onboarding, for everyone signed in; its own chunk. -->
				{#await import('#lib/Journey.svelte') then { default: Journey }}
					<Journey onGame={() => go({ v: 'game' })} />
				{/await}
			{:else if me && view === 'profile'}
				<!-- Your own account, for everyone signed in; its own chunk. -->
				{#await import('#lib/Profile.svelte') then { default: Profile }}
					<Profile role={me.role} onChanged={loadMe} onSignOut={signOut} />
				{/await}
			{:else if me && !isAdmin}
				<!-- A traveler's home is the league. The way to citizenship is parked (PARKED in apps.ts). -->
				{#if view === 'membership'}
					{#await import('#lib/Membership.svelte') then { default: Membership }}
						<Membership onGame={() => go({ v: 'game' })} onJourney={() => go({ v: 'journey' })} />
					{/await}
				{:else if view === 'game'}
					<!-- "Become a citizen" leads to the journey, never straight to the checkout. -->
					{#await import('#lib/GameScreen.svelte') then { default: GameScreen }}
						<GameScreen onMembership={() => go({ v: 'journey' })} />
					{/await}
				{:else}
					<League />
				{/if}
			{:else if me}
				{#if view === 'members'}
					<Members {me} />
				{:else if view === 'identities'}
					<!-- Every author, with its accounts; its own chunk, fetched when opened. -->
					{#key route.p}
						{#await import('#lib/Identities.svelte') then { default: Identities }}
							<Identities
								identity={route.p}
								onOpen={(p) => go({ v: 'identities', p })}
								onClose={() => go({ v: 'identities' })}
								onArtifact={(r) => go({ v: 'artifacts', r })}
							/>
						{/await}
					{/key}
				{:else if view === 'league'}
					<!-- The front page as visitors see it; an admin's own home is the Dashboard. -->
					<League />
				{:else if view === 'nominations'}
					<!-- What was nominated for the league, admins only; its own chunk. -->
					{#await import('#lib/league/Nominations.svelte') then { default: Nominations }}
						<Nominations />
					{/await}
				{:else if view === 'home'}
					<Dashboard role={me.role} onGo={(v) => go({ v })} />
				{:else if view === 'membership'}
					<!-- Admins go through the same onboarding as everyone. -->
					{#await import('#lib/Membership.svelte') then { default: Membership }}
						<Membership onGame={() => go({ v: 'game' })} onJourney={() => go({ v: 'journey' })} />
					{/await}
				{:else if view === 'game'}
					{#await import('#lib/GameScreen.svelte') then { default: GameScreen }}
						<GameScreen onMembership={() => go({ v: 'journey' })} />
					{/await}
				{:else if view === 'flows'}
					<!-- Every flow, admins only; its own chunk, fetched when opened. -->
					{#await import('#lib/Flows.svelte') then { default: Flows }}
						<Flows />
					{/await}
				{:else if view === 'playground'}
					<!-- The engine's three apps bring a GPU kernel: each its own chunk, fetched when opened. -->
					{#await import('#lib/engine/Playground.svelte') then { default: Playground }}
						<Playground />
					{/await}
				{:else if view === 'assets'}
					{#await import('#lib/engine/Library.svelte') then { default: Library }}
						<Library />
					{/await}
				{:else if view === 'timelines'}
					{#await import('#lib/engine/Timelines.svelte') then { default: Timelines }}
						<Timelines />
					{/await}
				{:else if view === 'inbox'}
					<!-- Every mail, admins only; its own chunk, fetched when opened. -->
					{#await import('#lib/Inbox.svelte') then { default: Inbox }}
						<Inbox mail={route.m} onMail={(m) => go({ v: 'inbox', m })} />
					{/await}
				{:else if view === 'stories'}
					<!-- The Stories view is its own chunk, fetched when opened. -->
					{#await import('#lib/StoriesView.svelte') then { default: StoriesView }}
						<StoriesView story={route.c} onStory={(c) => go({ v: 'stories', c })} />
					{/await}
				{:else if view === 'artifacts' && route.r && isHash(route.r)}
					{#key route.r}
						<FileView hash={route.r} onClose={() => go({ v: 'artifacts' })} />
					{/key}
				{:else if view === 'artifacts' && route.r}
					{#key route.r}
						<ArtifactView
							id={route.r}
							onClose={() => go({ v: 'artifacts' })}
							onIdentity={(p) => go({ v: 'identities', p })}
						/>
					{/key}
				{:else if view === 'artifacts'}
					<ArtifactLibrary onOpen={(r) => go({ v: 'artifacts', r })} />
				{:else}
					<!-- A view that is gone (an old link) lands on the Dashboard. -->
					<Dashboard role={me.role} onGo={(v) => go({ v })} />
				{/if}
			{:else}
				<div class="signin">
					<Card><Auth onSignedIn={loadMe} /></Card>
				</div>
			{/if}
		</Shell>
		{#if isAdmin && chatOpen}
			<MaiaChat onClose={() => (chatOpen = false)} />
		{/if}
	</main>
{/if}

<!-- The bottom bar's centre: signed in, the nav pill on every view, so home is one tap away
     and the account is its right wing; the star is everyone's, the chat the admins'.
     Signed out, the league's header has Sign in. -->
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
	main {
		max-width: 1400px;
		margin: 0 auto;
		padding: 1rem 1.25rem 7rem;
	}
	main.wide {
		max-width: none;
		padding: 0;
	}
	/* What ends at the foot of a picture ends above the nav pill. */
	main.pilled {
		--under: var(--bar-room);
	}
	.signin {
		width: min(30rem, 100%);
		margin: var(--space-6) auto;
	}
</style>
